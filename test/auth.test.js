import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { seedDb } from '../src/seed.js';
import { http, login, SEED, startTestApp } from './helpers.js';

let app;
before(async () => { app = await startTestApp(); });
after(async () => { await app.close(); });

const count = (where = '1=1') => app.db.prepare(`SELECT COUNT(*) n FROM users WHERE ${where}`).get().n;

test('seed: 2 organizadores + 1 participante, idempotente', () => {
  assert.equal(count("role='organizer'"), 2);
  assert.equal(count("role='participant'"), 1);
  seedDb(app.db);
  seedDb(app.db);
  assert.equal(count(), 3);
});

test('seed: as três credenciais entram', async () => {
  for (const u of [SEED.orgA, SEED.orgB, SEED.participant]) assert.ok(await login(app.baseUrl, u.email, u.password));
  const bad = await http(app.baseUrl).post('/login', { email: SEED.orgA.email, password: 'errada' });
  assert.equal(bad.status, 401);
});

test('signup: cria participante, entra, sai; rejeita duplicado/e-mail/senha', async () => {
  const c = http(app.baseUrl);
  const ok = await c.post('/signup', { name: 'Ana', email: 'ana@example.com', password: 'segredo1', role: 'organizer' });
  assert.equal(ok.status, 302);
  assert.equal(app.db.prepare("SELECT role FROM users WHERE email='ana@example.com'").get().role, 'participant');
  const cookie = ok.headers.getSetCookie()[0].split(';')[0];
  assert.match((await http(app.baseUrl, cookie).get('/login')).text, /Sair/);
  const out = await http(app.baseUrl, cookie).post('/logout', {});
  assert.equal(out.status, 302);
  assert.match((await http(app.baseUrl).get('/login')).text, /Entrar/);
  const before = count();
  assert.equal((await c.post('/signup', { name: 'Ana', email: 'ANA@example.com', password: 'segredo1' })).status, 409);
  assert.equal((await c.post('/signup', { name: 'X', email: 'abc', password: 'segredo1' })).status, 422);
  assert.equal((await c.post('/signup', { name: 'X', email: 'x@example.com', password: '123' })).status, 422);
  assert.equal(count(), before);
});

test('requireRole: anônimo→login, outro papel→403, papel certo→redirect para a lista', async () => {
  const anon = await http(app.baseUrl).get('/organizer');
  assert.equal(anon.status, 302);
  assert.equal(anon.location, '/login?next=%2Forganizer');
  const part = await login(app.baseUrl, SEED.participant.email, SEED.participant.password);
  assert.equal((await http(app.baseUrl, part).get('/organizer')).status, 403);
  const org = await login(app.baseUrl, SEED.orgA.email, SEED.orgA.password);
  const ok = await http(app.baseUrl, org).get('/organizer');
  assert.equal(ok.status, 302);
  assert.equal(ok.location, '/organizer/events');
  assert.equal((await http(app.baseUrl, org).get('/organizer/events')).status, 200);
});

test('login: next externo é ignorado', async () => {
  const r = await http(app.baseUrl).post('/login', { ...SEED.participant, next: '//evil.com' });
  assert.equal(r.location, '/');
});

test('login/signup: next com barra invertida é ignorado; campo repetido não gera 500', async () => {
  const r = await http(app.baseUrl).post('/login', { ...SEED.participant, next: '/\\evil.example' });
  assert.equal(r.location, '/');
  const res = await fetch(`${app.baseUrl}/signup`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'name=a&name=b&email=x@y.com&email=z@y.com&password=segredo1',
  });
  assert.equal(res.status, 422);
});

test('API de parceiros: sem chave e corpo grande de formulário continua 401', async () => {
  const res = await fetch(`${app.baseUrl}/api/partner/events/evt_x/purchases`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'a='.padEnd(200000, 'x'),
  });
  assert.equal(res.status, 401);
});
