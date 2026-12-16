import { Router } from 'express';
import { requireRole } from '../auth.js';
import { formatBRL } from '../lib/money.js';
import { availableSeats } from '../lib/seats.js';
import { esc, layout, notFound, send } from '../lib/views.js';
import { STATUS_LABELS, listTicketsByUser, purchaseTicket } from '../services/tickets.js';

export function purchaseRouter({ db, config }) {
  const r = Router();
  const buyPage = (req, event, { error } = {}) => layout({
    user: req.user, title: `Comprar — ${event.name}`,
    body: availableSeats(db, event) < 1
      ? `<h1>${esc(event.name)}</h1><p>Ingressos esgotados</p>`
      : `<h1>Comprar ingresso — ${esc(event.name)}</h1><p>Preço: ${formatBRL(event.price_cents)}</p>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
<form method="post" action="/events/${esc(event.id)}/buy">
<label>Número do cartão <input name="cardNumber" inputmode="numeric" autocomplete="off" required></label>
<button type="submit">Comprar</button></form>`,
  });
  const find = (id) => {
    const e = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    return e?.status === 'published' ? e : null;
  };

  r.get('/events/:id/buy', requireRole('participant'), (req, res) => {
    const event = find(req.params.id);
    if (!event) return notFound(req, res, 'Evento não encontrado');
    send(res, 200, buyPage(req, event));
  });

  r.post('/events/:id/buy', requireRole('participant'), (req, res) => {
    const cardNumber = String(req.body.cardNumber ?? '').replace(/[\s-]/g, '');
    const result = purchaseTicket(db, {
      eventId: req.params.id, buyerEmail: req.user.email, cardNumber, userId: req.user.id, channel: 'storefront',
    }, Date.now(), config.gatewayDelayScale);
    if (result.ok) return res.redirect('/my-tickets');
    const event = find(req.params.id);
    if (result.error === 'event_not_available' || !event) return notFound(req, res, 'Evento não encontrado');
    if (result.error === 'sold_out') return send(res, 409, buyPage(req, event));
    send(res, 422, buyPage(req, event, { error: 'Número do cartão inválido: informe 16 dígitos' }));
  });

  r.get('/my-tickets', requireRole('participant'), (req, res) => {
    const rows = listTicketsByUser(db, req.user.id).map((t) => `<tr data-testid="ticket-row">
<td>${esc(t.event_name)}</td><td data-testid="ticket-status">${STATUS_LABELS[t.status]}</td><td data-testid="ticket-code">${esc(t.code)}</td></tr>`).join('\n');
    send(res, 200, layout({
      user: req.user, title: 'Meus ingressos',
      body: `<h1>Meus ingressos</h1>${rows
        ? `<table><thead><tr><th>Evento</th><th>Status</th><th>Código</th></tr></thead><tbody>${rows}</tbody></table>`
        : '<p>Você ainda não comprou ingressos.</p>'}`,
    }));
  });

  return r;
}
