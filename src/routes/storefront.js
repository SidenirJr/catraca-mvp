import { Router } from 'express';
import { availableSeats } from '../lib/seats.js';
import { formatBr } from '../lib/time.js';
import { formatBRL } from '../lib/money.js';
import { esc, layout, notFound, send } from '../lib/views.js';
import { getEvent, listPublishedEvents } from '../services/events.js';

export function storefrontRouter({ db }) {
  const r = Router();

  r.get('/', (req, res) => {
    const items = listPublishedEvents(db).map((e) => `<li data-testid="event-item">
<a href="/events/${esc(e.id)}">${esc(e.name)}</a> — ${formatBr(e.starts_at)} — ${esc(e.location)} — ${formatBRL(e.price_cents)}</li>`).join('');
    const body = `<h1>Eventos</h1>${items ? `<ul>${items}</ul>` : '<p>Nenhum evento à venda no momento.</p>'}`;
    send(res, 200, layout({ user: req.user, title: 'Eventos', body }));
  });

  r.get('/events/:id', (req, res) => {
    const e = getEvent(db, req.params.id);
    // R02: só publicado (cancelado tem status próprio) é visível.
    if (!e || e.status !== 'published') return notFound(req, res, 'Evento não encontrado');
    const seats = availableSeats(db, e);
    const buy = seats > 0
      ? `<a data-testid="buy-link" href="/events/${esc(e.id)}/buy">Comprar ingresso</a>`
      : '<p data-testid="sold-out"><strong>Ingressos esgotados</strong></p>';
    const body = `<h1>${esc(e.name)}</h1>
<p>${formatBr(e.starts_at)} · ${esc(e.location)}</p>
<p>Preço: <strong>${formatBRL(e.price_cents)}</strong></p>
<p>Vagas disponíveis: <span data-testid="available-seats">${seats}</span></p>
${buy}`;
    send(res, 200, layout({ user: req.user, title: e.name, body }));
  });

  return r;
}
