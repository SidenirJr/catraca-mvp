// R05: ocupadas = pendentes + confirmados; disponíveis = lotação - ocupadas; cancelado = 0.
export function occupiedSeats(db, eventId) {
  return db.prepare(
    "SELECT COUNT(*) AS n FROM tickets WHERE event_id = ? AND status IN ('pending','confirmed')",
  ).get(eventId).n;
}

export function availableSeats(db, event) {
  if (event.status === 'cancelled') return 0;
  return Math.max(0, event.capacity - occupiedSeats(db, event.id));
}
