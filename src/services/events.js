import { tx } from '../db.js';
import { newId } from '../lib/ids.js';
import { parseBRL } from '../lib/money.js';
import { occupiedSeats } from '../lib/seats.js';
import { parseLocalDateTime } from '../lib/time.js';

// R01: valida os campos do formulário (strings) e devolve {errors} ou {values} já convertidos.
function validate(input = {}) {
  const errors = {};
  const name = String(input.name ?? '').trim();
  const location = String(input.location ?? '').trim();
  if (!name) errors.name = 'Informe o nome do evento.';
  if (!location) errors.location = 'Informe o local do evento.';
  const startsAt = parseLocalDateTime(String(input.startsAt ?? ''));
  if (startsAt === null) errors.startsAt = 'Informe uma data e hora válidas.';
  else if (startsAt <= Date.now()) errors.startsAt = 'A data de início precisa estar no futuro.';
  const capRaw = String(input.capacity ?? '').trim();
  const capacity = /^\d+$/.test(capRaw) ? Number(capRaw) : NaN;
  if (!Number.isSafeInteger(capacity) || capacity < 1) errors.capacity = 'A lotação precisa ser um número inteiro maior ou igual a 1.';
  const priceCents = parseBRL(String(input.price ?? ''));
  if (priceCents === null || priceCents <= 0 || priceCents > 100_000_000) errors.price = 'O preço precisa ser maior que zero e menor que R$ 1.000.000,00.';
  if (Object.keys(errors).length) return { errors };
  return { values: { name, location, startsAt, capacity, priceCents } };
}

export const getEvent = (db, id) => db.prepare('SELECT * FROM events WHERE id = ?').get(id) ?? null;

export const getOwnedEvent = (db, organizerId, id) =>
  db.prepare('SELECT * FROM events WHERE id = ? AND organizer_id = ?').get(id, organizerId) ?? null;

export const listEventsByOrganizer = (db, organizerId) =>
  db.prepare('SELECT * FROM events WHERE organizer_id = ? ORDER BY starts_at, id').all(organizerId);

export const listPublishedEvents = (db) =>
  db.prepare("SELECT * FROM events WHERE status = 'published' ORDER BY starts_at, id").all();

export function createEvent(db, organizerId, input) {
  const { errors, values: v } = validate(input);
  if (errors) return { ok: false, errors };
  const id = newId('evt');
  db.prepare(`INSERT INTO events (id, organizer_id, name, starts_at, location, capacity, price_cents, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?)`)
    .run(id, organizerId, v.name, v.startsAt, v.location, v.capacity, v.priceCents, Date.now());
  return { ok: true, event: getEvent(db, id) };
}

export function updateEvent(db, organizerId, eventId, input) {
  const current = getOwnedEvent(db, organizerId, eventId);
  if (!current) return { ok: false, code: 'not_found' };
  if (current.status === 'cancelled') return { ok: false, code: 'cancelled' };
  const { errors, values: v } = validate(input);
  if (errors) return { ok: false, errors };
  // R03/R07: a leitura das ocupadas e o UPDATE na mesma transação (compras também usam tx).
  // O status é relido dentro da tx e o UPDATE é guardado: cancelamento concorrente não é sobrescrito (R11).
  return tx(db, () => {
    const fresh = getOwnedEvent(db, organizerId, eventId);
    if (fresh.status === 'cancelled') return { ok: false, code: 'cancelled' };
    const occupied = occupiedSeats(db, eventId);
    if (v.capacity < occupied) {
      return { ok: false, errors: { capacity: `Lotação menor que as vagas ocupadas (${occupied}).` } };
    }
    // Só events.price_cents muda: cada ingresso guarda o seu próprio price_cents.
    db.prepare(`UPDATE events SET name = ?, starts_at = ?, location = ?, capacity = ?, price_cents = ?
      WHERE id = ? AND status != 'cancelled'`)
      .run(v.name, v.startsAt, v.location, v.capacity, v.priceCents, eventId);
    return { ok: true, event: getEvent(db, eventId) };
  });
}

export function publishEvent(db, organizerId, eventId) {
  const current = getOwnedEvent(db, organizerId, eventId);
  if (!current) return { ok: false, code: 'not_found' };
  if (current.status === 'cancelled') return { ok: false, code: 'cancelled' };
  const res = db.prepare("UPDATE events SET status = 'published' WHERE id = ? AND organizer_id = ? AND status = 'draft'")
    .run(eventId, organizerId);
  if (res.changes === 0) {
    // perdeu a corrida: reler para dizer por quê
    const now = getEvent(db, eventId);
    return { ok: false, code: now.status === 'cancelled' ? 'cancelled' : 'already_published' };
  }
  return { ok: true, event: getEvent(db, eventId) };
}
