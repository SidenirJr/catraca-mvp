import { tx } from '../db.js';

export const MSG = {
  invalid: 'Ingresso inválido para este evento',
  cancelled: 'Evento cancelado',
  notConfirmed: 'Ingresso não confirmado',
  used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
};

// R10: a primeira condição verdadeira, nesta ordem, define a mensagem. Não altera `status`.
export function checkIn(db, { eventId, code }, now = Date.now()) {
  const norm = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return tx(db, () => {
    const t = db.prepare('SELECT * FROM tickets WHERE code = ? AND event_id = ?').get(norm, String(eventId));
    if (!t) return { ok: false, message: MSG.invalid };
    const ev = db.prepare('SELECT status FROM events WHERE id = ?').get(t.event_id);
    if (ev.status === 'cancelled') return { ok: false, message: MSG.cancelled };
    if (t.status !== 'confirmed') return { ok: false, message: MSG.notConfirmed };
    if (t.checked_in === 1) return { ok: false, message: MSG.used };
    const r = db.prepare(`UPDATE tickets SET checked_in = 1, checked_in_at = ?
      WHERE id = ? AND checked_in = 0 AND status = 'confirmed'`).run(now, t.id);
    return r.changes === 1 ? { ok: true, message: MSG.ok } : { ok: false, message: MSG.used };
  });
}
