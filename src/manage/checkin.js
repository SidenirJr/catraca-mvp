import { esc } from '../lib/views.js';
import { registerSection } from './registry.js';

registerSection({
  id: 'checkin', order: 30,
  render: ({ event, flash }) => `<section><h2>Check-in</h2>
<form method="post" action="/organizer/events/${esc(event.id)}/checkin">
<label>Código do ingresso <input name="code" data-testid="checkin-code" required autocomplete="off"></label>
<button type="submit">Fazer check-in</button></form>
${flash ? `<p data-testid="checkin-result">${esc(flash.message)}</p>` : ''}</section>`,
});
