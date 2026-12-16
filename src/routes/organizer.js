import { Router } from 'express';
import { requireRole } from '../auth.js';
import { formatBr } from '../lib/time.js';
import { formatBRL } from '../lib/money.js';
import { esc, layout, send } from '../lib/views.js';
import { eventForm, renderManagePage, STATUS_LABEL } from '../manage/page.js';
import { loadOwnedEvent } from '../manage/owned.js';
import '../manage/index.js';
import { createEvent, listEventsByOrganizer, publishEvent, updateEvent } from '../services/events.js';

const FORM_FIELDS = ['name', 'startsAt', 'location', 'capacity', 'price'];
const pick = (body) => Object.fromEntries(FORM_FIELDS.map((k) => [k, String(body?.[k] ?? '')]));
const CODE_MSG = {
  cancelled: 'Evento cancelado: não pode ser editado nem publicado.',
  already_published: 'O evento já está publicado.',
  not_found: 'Evento não encontrado.',
};

export function organizerRouter({ db }) {
  const r = Router();
  r.use('/organizer', requireRole('organizer'));

  r.get('/organizer', (req, res) => res.redirect('/organizer/events'));

  r.get('/organizer/events', (req, res) => {
    const rows = listEventsByOrganizer(db, req.user.id).map((e) => `<tr>
<td><a href="/organizer/events/${esc(e.id)}">${esc(e.name)}</a></td><td>${formatBr(e.starts_at)}</td>
<td>${esc(e.location)}</td><td>${formatBRL(e.price_cents)}</td><td>${STATUS_LABEL[e.status]}</td></tr>`).join('');
    const body = `<h1>Meus eventos</h1><p><a href="/organizer/events/new">Novo evento</a></p>
${rows ? `<table><thead><tr><th>Evento</th><th>Início</th><th>Local</th><th>Preço</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Você ainda não criou eventos.</p>'}`;
    send(res, 200, layout({ user: req.user, title: 'Meus eventos', body }));
  });

  const newPage = (req, res, status = 200, values = {}, errors = {}) => send(res, status, layout({
    user: req.user, title: 'Novo evento',
    body: `<h1>Novo evento</h1>${eventForm({ action: '/organizer/events', submit: 'Criar evento', values, errors })}`,
  }));

  r.get('/organizer/events/new', (req, res) => newPage(req, res));

  r.post('/organizer/events', (req, res) => {
    const input = pick(req.body);
    const result = createEvent(db, req.user.id, input);
    if (!result.ok) return newPage(req, res, 422, input, result.errors);
    res.redirect(`/organizer/events/${result.event.id}`);
  });

  r.get('/organizer/events/:id', loadOwnedEvent, (req, res) => renderManagePage(req, res));

  r.post('/organizer/events/:id/edit', loadOwnedEvent, (req, res) => {
    const input = pick(req.body);
    const result = updateEvent(db, req.user.id, req.event.id, input);
    if (result.ok) return res.redirect(`/organizer/events/${req.event.id}`);
    if (result.code) return renderManagePage(req, res, { status: 409, errors: { form: CODE_MSG[result.code] } });
    renderManagePage(req, res, { status: 422, errors: result.errors, values: input });
  });

  r.post('/organizer/events/:id/publish', loadOwnedEvent, (req, res) => {
    const result = publishEvent(db, req.user.id, req.event.id);
    if (result.ok) return res.redirect(`/organizer/events/${req.event.id}`);
    renderManagePage(req, res, { status: 409, errors: { form: CODE_MSG[result.code] } });
  });

  return r;
}
