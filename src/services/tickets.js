import { tx } from '../db.js';
import { newCode, newId } from '../lib/ids.js';
import { availableSeats } from '../lib/seats.js';
import { gatewayPlan } from './gateway.js';

export const STATUS_LABELS = {
  pending: 'pendente', confirmed: 'confirmado', declined: 'recusado', cancelled: 'cancelado', refunded: 'estornado',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Ordem de verificação (usada pela F04): corpo inválido > evento indisponível > sem vaga.
// R07: leitura das vagas e INSERT na mesma transação BEGIN IMMEDIATE (lock de escrita entre conexões).
export function purchaseTicket(db, { eventId, buyerEmail, cardNumber, userId = null, channel }, now = Date.now(), scale = 1) {
  if (typeof buyerEmail !== 'string' || !EMAIL_RE.test(buyerEmail)
    || typeof cardNumber !== 'string' || !/^\d{16}$/.test(cardNumber)
    || (channel !== 'storefront' && channel !== 'partner')) return { ok: false, error: 'invalid_request' };
  const plan = gatewayPlan(cardNumber, scale);
  return tx(db, () => {
    const event = typeof eventId === 'string' ? db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) : null;
    if (!event || event.status !== 'published') return { ok: false, error: 'event_not_available' };
    if (availableSeats(db, event) < 1) return { ok: false, error: 'sold_out' };
    let code;
    do { code = newCode(); } while (db.prepare('SELECT 1 FROM tickets WHERE code = ?').get(code));
    const id = newId('tkt');
    db.prepare(`INSERT INTO tickets (id, code, event_id, user_id, buyer_email, channel, status, price_cents,
      gateway_outcome, gateway_due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`)
      .run(id, code, event.id, userId, buyerEmail, channel, event.price_cents, plan.outcome, now + plan.delayMs, now);
    return { ok: true, ticket: getTicket(db, id) };
  });
}

export function getTicket(db, id) {
  return db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) ?? null;
}

export function listTicketsByUser(db, userId) {
  return db.prepare(`SELECT t.*, e.name AS event_name FROM tickets t JOIN events e ON e.id = t.event_id
    WHERE t.user_id = ? ORDER BY t.created_at DESC, t.rowid DESC`).all(userId);
}
