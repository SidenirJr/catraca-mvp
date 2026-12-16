import { availableSeats } from '../lib/seats.js';

// R12: números calculados direto do banco, todos os canais (vitrine e API). Receita usa o preço do ingresso.
export function getDashboard(db, event) {
  const r = db.prepare(`SELECT
    COALESCE(SUM(status = 'confirmed'), 0) AS confirmed,
    COALESCE(SUM(status = 'pending'), 0) AS pending,
    COALESCE(SUM(status = 'confirmed' AND checked_in = 1), 0) AS checkins,
    COALESCE(SUM(CASE WHEN status = 'confirmed' THEN price_cents END), 0) AS revenueCents,
    COALESCE(SUM(status = 'refunded'), 0) AS refunded
    FROM tickets WHERE event_id = ?`).get(event.id);
  return { ...r, available: availableSeats(db, event) };
}
