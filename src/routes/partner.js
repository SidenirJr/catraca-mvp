import { createHash, timingSafeEqual } from 'node:crypto';
import express, { Router } from 'express';
import { availableSeats } from '../lib/seats.js';
import { toIsoBr } from '../lib/time.js';
import { listPublishedEvents } from '../services/events.js';
import { getTicket, purchaseTicket } from '../services/tickets.js';

const sha = (s) => createHash('sha256').update(String(s)).digest();

export function partnerRouter({ db, config }) {
  const r = Router();
  const expected = sha(config.partnerApiKey);

  // Primeiro middleware: vale também para rotas inexistentes sob /api/partner.
  r.use((req, res, next) => {
    const key = req.get('x-api-key');
    if (key !== undefined && timingSafeEqual(sha(key), expected)) return next();
    res.status(401).json({ error: 'unauthorized' });
  });

  r.get('/events', (req, res) => {
    res.json(listPublishedEvents(db).map((e) => ({
      id: e.id, name: e.name, startsAt: toIsoBr(e.starts_at), priceCents: e.price_cents,
      availableSeats: availableSeats(db, e),
    })));
  });

  // express.json só aqui, depois da chave; corpo malformado vira 422 (o erro cai no handler abaixo).
  const HTTP = { invalid_request: 422, event_not_available: 404, sold_out: 409 };
  r.post('/events/:eventId/purchases', express.json(), (req, res) => {
    const { buyerEmail, cardNumber } = req.body ?? {}; // body ausente/não-objeto vira undefined => invalid_request
    const result = purchaseTicket(db, {
      eventId: req.params.eventId, buyerEmail, cardNumber, userId: null, channel: 'partner',
    }, Date.now(), config.gatewayDelayScale);
    if (!result.ok) return res.status(HTTP[result.error]).json({ error: result.error });
    const t = result.ticket;
    res.status(202).json({ ticketId: t.id, code: t.code, status: t.status });
  });

  r.get('/tickets/:ticketId', (req, res) => {
    const t = getTicket(db, req.params.ticketId);
    if (!t) return res.status(404).json({ error: 'ticket_not_found' });
    res.json({ ticketId: t.id, code: t.code, eventId: t.event_id, status: t.status, checkedIn: Boolean(t.checked_in) });
  });

  r.use((err, req, res, next) => {
    if (err.type?.startsWith('entity.')) return res.status(422).json({ error: 'invalid_request' });
    next(err);
  });

  r.use((req, res) => res.status(404).json({ error: 'not_found' }));
  return r;
}
