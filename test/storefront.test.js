import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { http, insertEvent, insertTicket, startTestApp } from './helpers.js';

let app; let anon;
before(async () => { app = await startTestApp(); anon = http(app.baseUrl); });
after(async () => { await app.close(); });

test('vitrine lista só publicados, com nome, local, preço e link (F02-A3)', async () => {
  const pub = insertEvent(app.db, { name: 'Publicado Z', status: 'published', priceCents: 12345 });
  insertEvent(app.db, { name: 'Rascunho Z', status: 'draft' });
  insertEvent(app.db, { name: 'Cancelado Z', status: 'cancelled' });
  const page = (await anon.get('/')).text;
  assert.match(page, /Publicado Z/);
  assert.match(page, /R\$ 123,45/);
  assert.match(page, /Bar do Zé/);
  assert.ok(page.includes(`href="/events/${pub.id}"`));
  assert.ok(!page.includes('Rascunho Z'));
  assert.ok(!page.includes('Cancelado Z'));
});

test('detalhe: rascunho, cancelado e inexistente dão 404 (F02-A3, A10)', async () => {
  const d = insertEvent(app.db, { status: 'draft' });
  const c = insertEvent(app.db, { status: 'cancelled' });
  for (const id of [d.id, c.id, 'evt_nope']) assert.equal((await anon.get(`/events/${id}`)).status, 404);
});

test('detalhe: vagas e link de compra; esgotado troca o link pelo texto (F02-A9, X-13)', async () => {
  const ev = insertEvent(app.db, { capacity: 1, status: 'published' });
  const open = (await anon.get(`/events/${ev.id}`)).text;
  assert.ok(open.includes('data-testid="buy-link"'));
  assert.ok(open.includes(`href="/events/${ev.id}/buy"`));
  assert.ok(!open.includes('Ingressos esgotados'));
  const t = insertTicket(app.db, { eventId: ev.id, status: 'pending' });
  const full = (await anon.get(`/events/${ev.id}`)).text;
  assert.match(full, /Ingressos esgotados/);
  assert.ok(!full.includes('data-testid="buy-link"'));
  app.db.prepare("UPDATE tickets SET status = 'declined' WHERE id = ?").run(t.id);
  assert.ok((await anon.get(`/events/${ev.id}`)).text.includes('data-testid="buy-link"'));
});
