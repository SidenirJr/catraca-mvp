import { tx } from '../db.js';

// R11: cancelamento irreversível, tudo em uma transação (confirmados => refunded, pendentes => cancelled).
export function cancelEvent(db, organizerId, eventId, now = Date.now()) {
  return tx(db, () => {
    const event = db.prepare('SELECT * FROM events WHERE id = ? AND organizer_id = ?').get(eventId, organizerId);
    if (!event) return { ok: false, code: 'not_found' };
    if (event.status === 'cancelled') return { ok: false, code: 'already_cancelled' };
    if (event.status === 'draft') return { ok: false, code: 'not_published' };
    db.prepare("UPDATE events SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'published'").run(now, eventId);
    const refunded = Number(db.prepare("UPDATE tickets SET status = 'refunded' WHERE event_id = ? AND status = 'confirmed'").run(eventId).changes);
    const cancelled = Number(db.prepare("UPDATE tickets SET status = 'cancelled' WHERE event_id = ? AND status = 'pending'").run(eventId).changes);
    return { ok: true, refunded, cancelled };
  });
}
