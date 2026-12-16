# Spec — F06 Cancelamento

Critérios: F06-A1…A6, X-07, X-08. Wave 3. Regra: R11.

## Decisões técnicas
- `src/services/cancel.js`: `cancelEvent(db, organizerId, eventId, now=Date.now())` em uma única `tx`: evento do organizador? (senão `{ok:false,code:'not_found'}`); `cancelled` → `{ok:false,code:'already_cancelled'}`; `draft` → `{ok:false,code:'not_published'}`; senão `events.status='cancelled', cancelled_at=now`; `UPDATE tickets SET status='refunded' WHERE event_id=? AND status='confirmed'`; `UPDATE tickets SET status='cancelled' WHERE event_id=? AND status='pending'`; devolve `{ok:true, refunded, cancelled}`. Fica pronto **na própria requisição** (muito antes dos 10 s).
- **Resposta tardia do gateway**: garantida pela guarda `WHERE status='pending'` de `resolveDueTickets` (F03); a F06 verifica, não reimplementa.
- Irreversível: `updateEvent`/`publishEvent` (F02) já rejeitam `cancelled` (F02-A10); a F06 só testa a integração. Vitrine/API: `status='cancelled'` já exclui (F02 `listPublishedEvents`, F03 `event_not_available`, `seats`=0).
- `src/routes/cancel.js`: `POST /organizer/events/:id/cancel` (`requireRole('organizer')` + `loadOwnedEvent`); erro → 409 via `renderManagePage` com mensagem; sucesso → 302 para a gestão.
- Seção "Cancelamento" (`src/manage/cancel.js`, `registerSection({id:'cancel', order:40})`): evento `published` → botão "Cancelar evento" (formulário POST com `onsubmit="return confirm(…)"`); `cancelled` → texto "Evento cancelado"; `draft` → nada.
- Montagem: uma linha em `routes/index.js` e uma em `manage/index.js`.

## Interfaces consumidas
F02: `registerSection`, `renderManagePage`, `loadOwnedEvent`, `updateEvent`/`publishEvent`; F03: `resolveDueTickets`, `purchaseTicket`, `tickets`; F01: `tx`, `seats`.
