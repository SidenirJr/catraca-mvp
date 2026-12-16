import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { insertUser } from '../src/auth.js';
import { loadConfig } from '../src/config.js';
import { newCode, newId } from '../src/lib/ids.js';
import { startServer } from '../src/server.js';

export async function startTestApp({ gatewayDelayScale = 0.01, seed = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'catraca-'));
  const config = { ...loadConfig({}), port: 0, dbPath: join(dir, 'test.db'), gatewayDelayScale };
  const app = await startServer(config, { seed });
  return {
    ...app,
    dir,
    baseUrl: `http://127.0.0.1:${app.port}`,
    close: async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); },
  };
}

export function createUser(db, { role = 'participant', name = 'Fulano', email, password = 'senha123' } = {}) {
  const mail = email || `${newId('u')}@test.local`;
  return { id: insertUser(db, { name, email: mail, password, role }), email: mail, password };
}

export function insertEvent(db, o = {}) {
  const organizerId = o.organizerId
    || db.prepare("SELECT id FROM users WHERE email = 'organizador.a@catraca.test'").get()?.id
    || createUser(db, { role: 'organizer' }).id;
  const ev = {
    id: newId('evt'), organizerId, name: 'Show de Teste', startsAt: Date.now() + 30 * 86400e3,
    location: 'Bar do Zé', capacity: 10, priceCents: 10000, status: 'published', ...o,
  };
  db.prepare(`INSERT INTO events (id, organizer_id, name, starts_at, location, capacity, price_cents, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(ev.id, ev.organizerId, ev.name, ev.startsAt, ev.location, ev.capacity, ev.priceCents, ev.status, Date.now());
  return db.prepare('SELECT * FROM events WHERE id = ?').get(ev.id);
}

export function insertTicket(db, o = {}) {
  const t = {
    id: newId('tkt'), code: newCode(), eventId: o.eventId, userId: null, buyerEmail: 'comprador@test.local',
    channel: 'partner', status: 'pending', priceCents: 10000, checkedIn: 0,
    gatewayOutcome: 'approved', gatewayDueAt: Date.now() + 3000, ...o,
  };
  db.prepare(`INSERT INTO tickets (id, code, event_id, user_id, buyer_email, channel, status, price_cents,
    checked_in, gateway_outcome, gateway_due_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(t.id, t.code, t.eventId, t.userId, t.buyerEmail, t.channel, t.status, t.priceCents, t.checkedIn,
      t.gatewayOutcome, t.gatewayDueAt, Date.now());
  return db.prepare('SELECT * FROM tickets WHERE id = ?').get(t.id);
}

// Cliente HTTP sem seguir redirects, com jar de cookie opcional.
export function http(baseUrl, cookie = '') {
  const call = async (method, path, { form, json, headers = {} } = {}) => {
    const h = { ...headers };
    if (cookie) h.cookie = cookie;
    let body;
    if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
    const res = await fetch(baseUrl + path, { method, headers: h, body, redirect: 'manual' });
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, location: res.headers.get('location') };
  };
  return {
    get: (p, o) => call('GET', p, o),
    post: (p, form, o) => call('POST', p, { form, ...o }),
    postJson: (p, json, o) => call('POST', p, { json, ...o }),
  };
}

export async function login(baseUrl, email, password) {
  const res = await http(baseUrl).post('/login', { email, password });
  const cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('sid='));
  if (!cookie) throw new Error(`login falhou (${res.status}) para ${email}`);
  return cookie;
}

export const SEED = {
  orgA: { email: 'organizador.a@catraca.test', password: 'Organizador-A-123' },
  orgB: { email: 'organizador.b@catraca.test', password: 'Organizador-B-123' },
  participant: { email: 'participante@catraca.test', password: 'Participante-123' },
  partnerKey: 'catraca-parceiro-dev-key',
};
