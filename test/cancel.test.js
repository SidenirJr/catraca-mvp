import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { cancelEvent } from '../src/services/cancel.js';
import { resolveDueTickets } from '../src/services/gateway.js';
import { createUser, insertEvent, insertTicket, http, login, SEED, startTestApp } from './helpers.js';

let app; let web; let orgA; let orgB; let idA; let idB;
before(async () => {
  app = await startTestApp({ gatewayDelayScale: 0.05 });
  web = http(app.baseUrl);
  orgA = http(app.baseUrl, await login(app.baseUrl, SEED.orgA.email, SEED.orgA.password));
  orgB = http(app.baseUrl, await login(app.baseUrl, SEED.orgB.email, SEED.orgB.password));
  const id = (email) => app.db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  idA = id(SEED.orgA.email); idB = id(SEED.orgB.email);
});
after(async () => { await app.close(); });

const ev = (o = {}) => insertEvent(app.db, { organizerId: idA, ...o });
const status = (id) => app.db.prepare('SELECT status FROM tickets WHERE id = ?').get(id).status;
const evStatus = (id) => app.db.prepare('SELECT status FROM events WHERE id = ?').get(id).status;

test('F06-A1/A2: cancela publicado; confirmado => refunded, pendente => cancelled; demais intactos', () => {
  const e = ev();
  const c = insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  const p = insertTicket(app.db, { eventId: e.id, status: 'pending' });
  const d = insertTicket(app.db, { eventId: e.id, status: 'declined' });
  const other = insertTicket(app.db, { eventId: ev().id, status: 'confirmed' });
  const now = Date.now();
  assert.deepEqual(cancelEvent(app.db, idA, e.id, now), { ok: true, refunded: 1, cancelled: 1 });
  assert.equal(status(c.id), 'refunded');
  assert.equal(status(p.id), 'cancelled');
  assert.equal(status(d.id), 'declined');
  assert.equal(status(other.id), 'confirmed');
  const row = app.db.prepare('SELECT status, cancelled_at FROM events WHERE id = ?').get(e.id);
  assert.deepEqual({ ...row }, { status: 'cancelled', cancelled_at: now });
});

test('F06-A1/A6: segundo cancelamento, rascunho e outro organizador não alteram nada', () => {
  const e = ev();
  const t = insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  assert.equal(cancelEvent(app.db, idB, e.id).code, 'not_found');
  assert.equal(evStatus(e.id), 'published');
  assert.equal(status(t.id), 'confirmed');
  assert.equal(cancelEvent(app.db, idA, e.id).ok, true);
  assert.equal(cancelEvent(app.db, idA, e.id).code, 'already_cancelled');
  assert.equal(status(t.id), 'refunded');
  const d = ev({ status: 'draft' });
  assert.equal(cancelEvent(app.db, idA, d.id).code, 'not_published');
  assert.equal(evStatus(d.id), 'draft');
  assert.equal(cancelEvent(app.db, idA, 'evt_inexistente').code, 'not_found');
});

test('F06-A3/X-08: resposta tardia do gateway não altera cancelados/estornados', () => {
  const now = Date.now();
  const e = ev();
  const slow = insertTicket(app.db, { eventId: e.id, status: 'pending', gatewayOutcome: 'approved', gatewayDueAt: now + 30000 });
  const slowDecl = insertTicket(app.db, { eventId: e.id, status: 'pending', gatewayOutcome: 'declined', gatewayDueAt: now + 30000 });
  const ok = insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  assert.equal(cancelEvent(app.db, idA, e.id, now).ok, true);
  assert.equal(resolveDueTickets(app.db, now + 60000) >= 0, true);
  assert.equal(status(slow.id), 'cancelled');
  assert.equal(status(slowDecl.id), 'cancelled');
  assert.equal(status(ok.id), 'refunded');
});

test('F06-A5: availableSeats = 0 mesmo com ingressos antigos', async () => {
  const { availableSeats } = await import('../src/lib/seats.js');
  const e = ev({ capacity: 5 });
  insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  cancelEvent(app.db, idA, e.id);
  assert.equal(availableSeats(app.db, app.db.prepare('SELECT * FROM events WHERE id = ?').get(e.id)), 0);
});

test('C01/X-07: POST cancel => 302; edit/publish 409; novo cancel 409; segue cancelado', async () => {
  const e = ev({ name: 'Para Cancelar' });
  const res = await orgA.post(`/organizer/events/${e.id}/cancel`, {});
  assert.equal(res.status, 302);
  assert.equal(res.location, `/organizer/events/${e.id}`);
  const form = { name: 'Novo', startsAt: '2099-01-01T10:00', location: 'X', capacity: '5', price: '10,00' };
  assert.equal((await orgA.post(`/organizer/events/${e.id}/edit`, form)).status, 409);
  assert.equal((await orgA.post(`/organizer/events/${e.id}/publish`, {})).status, 409);
  const again = await orgA.post(`/organizer/events/${e.id}/cancel`, {});
  assert.equal(again.status, 409);
  assert.match(again.text, /já foi cancelado/);
  const row = app.db.prepare('SELECT name, status FROM events WHERE id = ?').get(e.id);
  assert.deepEqual({ ...row }, { name: 'Para Cancelar', status: 'cancelled' });
});

test('C06/F06-A6: rascunho 409 e segue rascunho; outro organizador 404; visitante/participante barrados', async () => {
  const d = ev({ status: 'draft' });
  const r = await orgA.post(`/organizer/events/${d.id}/cancel`, {});
  assert.equal(r.status, 409);
  assert.equal(evStatus(d.id), 'draft');
  const e = ev();
  const b = await orgB.post(`/organizer/events/${e.id}/cancel`, {});
  assert.equal(b.status, 404);
  assert.equal(evStatus(e.id), 'published');
  assert.equal((await orgA.post('/organizer/events/evt_nao_existe/cancel', {})).status, 404);
  assert.equal((await web.post(`/organizer/events/${e.id}/cancel`, {})).status, 302);
  const p = createUser(app.db);
  const part = http(app.baseUrl, await login(app.baseUrl, p.email, p.password));
  assert.equal((await part.post(`/organizer/events/${e.id}/cancel`, {})).status, 403);
  assert.equal(evStatus(e.id), 'published');
});

test('C07: gestão mostra botão só em publicado; cancelado mostra aviso sem edição nem botão; rascunho nada', async () => {
  const e = ev();
  const pub = (await orgA.get(`/organizer/events/${e.id}`)).text;
  assert.match(pub, /Cancelar evento/);
  assert.match(pub, new RegExp(`action="/organizer/events/${e.id}/cancel"`));
  assert.match(pub, /onsubmit="return confirm\(/);
  assert.doesNotMatch(pub, /Evento cancelado/);
  const d = (await orgA.get(`/organizer/events/${ev({ status: 'draft' }).id}`)).text;
  assert.doesNotMatch(d, /Cancelar evento|Evento cancelado/);
  await orgA.post(`/organizer/events/${e.id}/cancel`, {});
  const can = (await orgA.get(`/organizer/events/${e.id}`)).text;
  assert.match(can, /Evento cancelado/);
  assert.doesNotMatch(can, /Cancelar evento/);
  assert.doesNotMatch(can, /Salvar alterações|name="capacity"/);
});

test('C04/F06-A4: vitrine, detalhe e compra devolvem 404 após cancelar; compra não cria ingresso', async () => {
  const e = ev({ name: 'Evento Sumido' });
  assert.match((await web.get('/')).text, /Evento Sumido/);
  await orgA.post(`/organizer/events/${e.id}/cancel`, {});
  assert.doesNotMatch((await web.get('/')).text, /Evento Sumido/);
  assert.equal((await web.get(`/events/${e.id}`)).status, 404);
  const p = createUser(app.db);
  const part = http(app.baseUrl, await login(app.baseUrl, p.email, p.password));
  assert.equal((await part.get(`/events/${e.id}/buy`)).status, 404);
  assert.equal((await part.post(`/events/${e.id}/buy`, { cardNumber: '4000000000000001' })).status, 404);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM tickets WHERE event_id = ?').get(e.id).n, 0);
});

test('X-08 e2e: confirmado + pendente lento; cancelar; esperar o gateway; estados mantidos', async () => {
  const e = ev({ capacity: 5 });
  const p = createUser(app.db);
  const part = http(app.baseUrl, await login(app.baseUrl, p.email, p.password));
  await part.post(`/events/${e.id}/buy`, { cardNumber: '4000000000000001' }); // ~100-225 ms
  await part.post(`/events/${e.id}/buy`, { cardNumber: '4000000000000003' }); // ~1,5-2 s
  await new Promise((r) => setTimeout(r, 700));
  const st = () => app.db.prepare('SELECT status FROM tickets WHERE event_id = ? ORDER BY rowid').all(e.id).map((t) => t.status);
  assert.deepEqual(st(), ['confirmed', 'pending']);
  assert.equal((await orgA.post(`/organizer/events/${e.id}/cancel`, {})).status, 302);
  assert.deepEqual(st(), ['refunded', 'cancelled']);
  await new Promise((r) => setTimeout(r, 2800)); // passa do vencimento do pendente
  assert.deepEqual(st(), ['refunded', 'cancelled']);
});
