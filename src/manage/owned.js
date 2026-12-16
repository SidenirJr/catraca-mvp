import { notFound } from '../lib/views.js';
import { getOwnedEvent } from '../services/events.js';

// R13: guarda de propriedade. Depende de requireRole('organizer') antes (usa req.user).
// Evento inexistente ou de outro organizador: 404 sem nenhum dado do evento.
export function loadOwnedEvent(req, res, next) {
  const event = getOwnedEvent(req.app.locals.db, req.user.id, req.params.id);
  if (!event) return notFound(req, res, 'Evento não encontrado');
  req.event = event;
  next();
}
