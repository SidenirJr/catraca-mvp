import { formatBRL } from '../lib/money.js';
import { getDashboard } from '../services/dashboard.js';
import { registerSection } from './registry.js';

// R12: só chega ao dono (a página de gestão já passa por loadOwnedEvent).
registerSection({
  id: 'panel', order: 10,
  render: ({ db, event }) => {
    const d = getDashboard(db, event);
    const item = (id, label, value) => `<li>${label}: <strong data-testid="panel-${id}">${value}</strong></li>`;
    return `<section><h2>Painel</h2><ul>
${item('confirmed', 'Confirmados', d.confirmed)}
${item('pending', 'Pendentes', d.pending)}
${item('checkins', 'Check-ins', d.checkins)}
${item('available', 'Vagas disponíveis', d.available)}
${item('revenue', 'Receita', formatBRL(d.revenueCents))}
${item('refunded', 'Estornados', d.refunded)}
</ul></section>`;
  },
});
