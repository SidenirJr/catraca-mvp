import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { toInputValue } from '../src/lib/time.js';
import { registerSection, unregisterSection } from '../src/manage/registry.js';
import { createUser, http, insertEvent, insertTicket, login, SEED, startTestApp } from './helpers.js';

let app; let A; let B; let P; let anon; let idA;
const future = () => toInputValue(Date.now() + 30 * 86400e3);
const form = (o = {}) => ({ name: 'Jazz no Porão', startsAt: future(), location: 'Porão', capacity: '2', price: '100,00', ...o });
const count = () => app.db.prepare('SELECT COUNT(*) n FROM events').get().n;
const idFromLocation = (loc) => loc.split('/').pop();

before(async () => {
  app = await startTestApp();
  A = http(app.baseUrl, await login(app.baseUrl, SEED.orgA.email, SEED.orgA.password));
  B = http(app.baseUrl, await login(app.baseUrl, SEED.orgB.email, SEED.orgB.password));
  P = http(app.baseUrl, await login(app.baseUrl, SEED.participant.email, SEED.participant.password));
  anon = http(app.baseUrl);
  idA = app.db.prepare("SELECT id FROM users WHERE email = ?").get(SEED.orgA.email).id;
});
after(async () => { await app.close(); });

test('C01: cria rascunho, 302 para a gestão, listado como rascunho (F02-A1)', async () => {
  const r = await A.post('/organizer/events', form({ name: 'Evento C01' }));
  assert.equal(r.status, 302);
  assert.match(r.location, /^\/organizer\/events\/evt_/);
  const ev = app.db.prepare('SELECT * FROM events WHERE id = ?').get(idFromLocation(r.location));
  assert.equal(ev.status, 'draft');
  assert.equal(ev.price_cents, 10000);
  const list = await A.get('/organizer/events');
  assert.match(list.text, /Evento C01/);
  assert.match(list.text, /rascunho/);
});

test('C02/C11: entradas inválidas dão 422 com mensagem e nada é criado (F02-A2)', async () => {
  const n = count();
  const bad = [
    { startsAt: toInputValue(Date.now() - 86400e3) }, { capacity: '0' }, { capacity: '1.5' },
    { price: '0' }, { price: 'abc' }, { name: '' },
  ];
  for (const b of bad) {
    const r = await A.post('/organizer/events', form(b));
    assert.equal(r.status, 422, JSON.stringify(b));
    assert.match(r.text, /class="error"/);
  }
  assert.equal(count(), n);
  const ev = (await A.post('/organizer/events', form())).location;
  const edit = await A.post(`${ev}/edit`, form({ startsAt: toInputValue(Date.now() - 86400e3) }));
  assert.equal(edit.status, 422);
  assert.match(edit.text, /no futuro/);
});

test('C03/C04: gestão tem formulário, Publicar e endereço próprio; publicar leva à vitrine (F02-A3, A4)', async () => {
  const loc = (await A.post('/organizer/events', form({ name: 'Evento C03' }))).location;
  const id = idFromLocation(loc);
  const page = await A.get(loc);
  assert.equal(page.status, 200);
  assert.match(page.text, /action="[^"]+\/edit"/);
  assert.match(page.text, /Salvar alterações/);
  assert.match(page.text, />Publicar</);
  assert.match(page.text, /rascunho/);
  assert.ok(!(await anon.get('/')).text.includes('Evento C03'));
  assert.equal((await anon.get(`/events/${id}`)).status, 404);
  const pub = await A.post(`${loc}/publish`, {});
  assert.equal(pub.status, 302);
  assert.match((await anon.get('/')).text, /Evento C03/);
  assert.equal((await anon.get(`/events/${id}`)).status, 200);
  const after = await A.get(loc);
  assert.ok(!after.text.includes('>Publicar<'));
  assert.match(after.text, /publicado/);
  assert.equal((await A.post(`${loc}/publish`, {})).status, 409);
});

test('C05/C06: lotação x ocupadas e preço x snapshot via HTTP (F02-A5, A6)', async () => {
  const ev = insertEvent(app.db, { organizerId: idA, capacity: 2, priceCents: 10000 });
  const t1 = insertTicket(app.db, { eventId: ev.id, status: 'pending', priceCents: 10000 });
  insertTicket(app.db, { eventId: ev.id, status: 'confirmed', priceCents: 10000 });
  const path = `/organizer/events/${ev.id}`;
  const low = await A.post(`${path}/edit`, form({ capacity: '1' }));
  assert.equal(low.status, 422);
  assert.match(low.text, /menor que as vagas ocupadas/);
  assert.equal(app.db.prepare('SELECT capacity FROM events WHERE id = ?').get(ev.id).capacity, 2);
  const up = await A.post(`${path}/edit`, form({ capacity: '3', price: '150,00' }));
  assert.equal(up.status, 302);
  const row = app.db.prepare('SELECT capacity, price_cents FROM events WHERE id = ?').get(ev.id);
  assert.deepEqual({ ...row }, { capacity: 3, price_cents: 15000 });
  assert.equal(app.db.prepare('SELECT price_cents FROM tickets WHERE id = ?').get(t1.id).price_cents, 10000);
  assert.match((await A.get(path)).text, /150,00/);
});

test('C07: organizador B não vê nem opera evento de A (F02-A7)', async () => {
  const ev = insertEvent(app.db, { organizerId: idA, name: 'Segredo do A', capacity: 77, status: 'draft' });
  insertTicket(app.db, { eventId: ev.id, status: 'confirmed' });
  const path = `/organizer/events/${ev.id}`;
  assert.ok(!(await B.get('/organizer/events')).text.includes('Segredo do A'));
  for (const r of [await B.get(path), await B.post(`${path}/edit`, form({ name: 'Hackeado' })), await B.post(`${path}/publish`, {})]) {
    assert.equal(r.status, 404);
    assert.ok(!r.text.includes('Segredo do A'));
    assert.ok(!r.text.includes('77'));
    assert.match(r.text, /Evento não encontrado/);
  }
  const row = app.db.prepare('SELECT name, status FROM events WHERE id = ?').get(ev.id);
  assert.deepEqual({ ...row }, { name: 'Segredo do A', status: 'draft' });
  assert.equal((await B.get('/organizer/events/evt_inexistente')).status, 404);
});

test('C08: anônimo vai ao login e participante recebe 403 (F02-A8)', async () => {
  const ev = insertEvent(app.db, { organizerId: idA });
  for (const p of ['/organizer', '/organizer/events', '/organizer/events/new', `/organizer/events/${ev.id}`]) {
    const a = await anon.get(p);
    assert.equal(a.status, 302, p);
    assert.match(a.location, /^\/login/);
    assert.equal((await P.get(p)).status, 403, p);
  }
  assert.equal((await anon.post('/organizer/events', form())).status, 302);
  assert.equal((await P.post('/organizer/events', form())).status, 403);
  assert.equal((await P.post(`/organizer/events/${ev.id}/publish`, {})).status, 403);
});

test('C10: cancelado: edição e publicação recusadas, sem formulário (F02-A10)', async () => {
  const ev = insertEvent(app.db, { organizerId: idA, status: 'cancelled', name: 'Cancelado X' });
  const path = `/organizer/events/${ev.id}`;
  const page = await A.get(path);
  assert.equal(page.status, 200);
  assert.ok(!page.text.includes('Salvar alterações'));
  assert.ok(!page.text.includes('>Publicar<'));
  assert.match(page.text, /cancelado/);
  assert.equal((await A.post(`${path}/edit`, form({ name: 'Novo nome' }))).status, 409);
  assert.equal((await A.post(`${path}/publish`, {})).status, 409);
  const row = app.db.prepare('SELECT name, status FROM events WHERE id = ?').get(ev.id);
  assert.deepEqual({ ...row }, { name: 'Cancelado X', status: 'cancelled' });
});

test('C13: seções registradas aparecem na gestão do dono, com flash, e não na de outro (F02-A4, X-05, X-09)', async () => {
  registerSection({ id: 'teste-b', order: 20, render: ({ event, flash }) => `<section>SEC-B ${event.name} ${flash ?? ''}</section>` });
  registerSection({ id: 'teste-a', order: 10, render: () => '<section>SEC-A</section>' });
  try {
    const ev = insertEvent(app.db, { organizerId: idA, name: 'Com seções' });
    const mine = await A.get(`/organizer/events/${ev.id}`);
    assert.match(mine.text, /SEC-A[\s\S]*SEC-B Com seções/);
    const other = await B.get(`/organizer/events/${ev.id}`);
    assert.ok(!other.text.includes('SEC-'));
  } finally { unregisterSection('teste-a'); unregisterSection('teste-b'); }
});

test('GET /organizer redireciona para a lista; nome é escapado', async () => {
  const r = await A.get('/organizer');
  assert.equal(r.location, '/organizer/events');
  const loc = (await A.post('/organizer/events', form({ name: '<script>x</script>' }))).location;
  const page = await A.get(loc);
  assert.ok(!page.text.includes('<script>x'));
  createUser(app.db); // helper sanity: não afeta nada
});
