import { esc, layout, send } from '../lib/views.js';
import { formatBRL } from '../lib/money.js';
import { toInputValue } from '../lib/time.js';
import { renderSections } from './registry.js';

export const STATUS_LABEL = { draft: 'rascunho', published: 'publicado', cancelled: 'cancelado' };

// Valores iniciais do formulário a partir de um evento do banco.
export const formValues = (e) => ({
  name: e.name, startsAt: toInputValue(e.starts_at), location: e.location,
  capacity: String(e.capacity), price: formatBRL(e.price_cents).replace('R$ ', '').replace(/\./g, ''),
});

const err = (errors, k) => (errors[k] ? `<span class="error" role="alert">${esc(errors[k])}</span>` : '');

export function eventForm({ action, submit, values = {}, errors = {} }) {
  return `<form method="post" action="${action}">
<label>Nome <input name="name" required value="${esc(values.name)}"> ${err(errors, 'name')}</label>
<label>Data e hora de início <input name="startsAt" type="datetime-local" required value="${esc(values.startsAt)}"> ${err(errors, 'startsAt')}</label>
<label>Local <input name="location" required value="${esc(values.location)}"> ${err(errors, 'location')}</label>
<label>Lotação <input name="capacity" type="number" min="1" step="1" required value="${esc(values.capacity)}"> ${err(errors, 'capacity')}</label>
<label>Preço (R$) <input name="price" required inputmode="decimal" value="${esc(values.price)}"> ${err(errors, 'price')}</label>
<button type="submit">${submit}</button></form>`;
}

// Gestão completa do evento em req.event (preenchido por loadOwnedEvent). Também usada pelos
// POSTs de F05/F06/F07 para responder na mesma página: flash = {[idDaSeção]: valor}.
export function renderManagePage(req, res, { status = 200, flash = {}, errors = {}, values } = {}) {
  const { db } = req.app.locals;
  const e = req.event;
  const base = `/organizer/events/${esc(e.id)}`;
  const edit = e.status === 'cancelled' ? '' : `<h2>Editar</h2>
${eventForm({ action: `${base}/edit`, submit: 'Salvar alterações', values: values || formValues(e), errors })}`;
  const publish = e.status === 'draft'
    ? `<form method="post" action="${base}/publish"><button type="submit">Publicar</button></form>` : '';
  const body = `<p><a href="/organizer/events">&larr; Meus eventos</a></p>
<h1 data-testid="event-name">${esc(e.name)}</h1>
<p>Status: <strong data-testid="event-status">${STATUS_LABEL[e.status]}</strong> · ${esc(e.location)} · ${formatBRL(e.price_cents)} · lotação ${e.capacity}</p>
${errors.form ? `<p class="error" role="alert">${esc(errors.form)}</p>` : ''}
${publish}
${edit}
${renderSections({ db, event: e, user: req.user, req, flash })}`;
  send(res, status, layout({ user: req.user, title: e.name, body }));
}
