import { esc } from '../lib/views.js';
import { registerSection } from './registry.js';

// R11: botão só em evento publicado; cancelado mostra o aviso; rascunho nada. Flash = mensagem de erro do POST.
registerSection({
  id: 'cancel', order: 40,
  render: ({ event, flash }) => {
    if (event.status === 'cancelled') return '<section><h2>Cancelamento</h2><p data-testid="cancelled-notice">Evento cancelado</p></section>';
    if (event.status !== 'published') return '';
    return `<section><h2>Cancelamento</h2>${flash ? `<p class="error" role="alert">${esc(flash)}</p>` : ''}
<form method="post" action="/organizer/events/${esc(event.id)}/cancel" onsubmit="return confirm('Cancelar o evento? Esta ação é irreversível: ingressos confirmados serão estornados e os pendentes cancelados.')">
<button type="submit">Cancelar evento</button></form></section>`;
  },
});
