# Plano — F03

1. `services/gateway.js` (`gatewayPlan`, `resolveDueTickets`, `startGatewayWorker`) + testes (faixas de atraso, mapeamento por final de cartão, guarda de R11).
2. `services/tickets.js` (`purchaseTicket`, `getTicket`, `listTicketsByUser`, `STATUS_LABELS`) + testes (R05/R06/R07/R08/R09/preço snapshot/validação).
3. Teste de concorrência multi-conexão com `worker_threads` (2 rodadas).
4. `routes/purchase.js` (`/events/:id/buy`, `/my-tickets`), montagem e `background.js`.
5. Testes HTTP: fluxo participante 0001 pendente→confirmado, 0002 recusado libera vaga, esgotado 409, cartão inválido sem ingresso.
6. Commits pequenos e frequentes; PR para `main`.
