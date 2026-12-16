# Spec — F03 Compra, vagas e gateway

Critérios: F03-A1…A13, X-02, X-04, X-06, X-08, X-10, X-13 (parte F03). Wave 2 (paralela à F02). Regras: R05, R06, R07, R08, R09.

## Decisões técnicas
- **`src/services/tickets.js`**
  - `purchaseTicket(db, {eventId, buyerEmail, cardNumber, userId=null, channel}, now=Date.now(), scale)` → `{ok:true, ticket}` | `{ok:false, error}` com `error ∈ 'invalid_request' | 'event_not_available' | 'sold_out'`. **Ordem de verificação** (usada pela F04): (1) corpo inválido: `buyerEmail` string com formato de e-mail, `cardNumber` string `^\d{16}$`, `channel ∈ storefront|partner`; (2) evento inexistente/rascunho/cancelado → `event_not_available`; (3) sem vaga → `sold_out`.
  - Passos 2–3 e o `INSERT` rodam em `tx(db, …)` (`BEGIN IMMEDIATE`): lê o evento, `occupiedSeats` (F01), compara com `capacity`, insere o ingresso `status='pending'`, `price_cents = event.price_cents` (preço vigente), `code = newCode()` (reintenta em colisão de UNIQUE), `gateway_outcome` e `gateway_due_at` calculados na hora (R06: responde sem esperar o gateway).
  - `getTicket(db,id)`, `listTicketsByUser(db,userId)` (com `event_name`, mais novos primeiro), `STATUS_LABELS = {pending:'pendente', confirmed:'confirmado', declined:'recusado', cancelled:'cancelado', refunded:'estornado'}`.
- **`src/services/gateway.js`**
  - `gatewayPlan(cardNumber, scale=1)` → `{outcome:'approved'|'declined', delayMs}`: final `0001` aprovado e `0002` recusado e qualquer outro recusado com atraso uniforme em **[2000, 4500] ms**; `0003` aprovado e `0004` recusado com atraso uniforme em **[30000, 39000] ms**. O atraso é multiplicado por `scale` (`GATEWAY_DELAY_SCALE`, padrão 1; só testes usam <1).
  - `resolveDueTickets(db, now)` → um único `UPDATE tickets SET status = CASE gateway_outcome WHEN 'approved' THEN 'confirmed' ELSE 'declined' END WHERE status='pending' AND gateway_due_at <= ?`. A cláusula `status='pending'` é a guarda de R11 (resposta tardia não muda `cancelled`/`refunded`) e a recusa libera a vaga porque `declined` não conta em `occupiedSeats`.
  - `startGatewayWorker(ctx, {intervalMs=250})` → `setInterval` que chama `resolveDueTickets`; devolve `stop()`. O estado vive no banco: reiniciar o processo não perde pendentes (F03-A12). Registrado em `src/background.js` (uma linha).
- **Rotas** (`src/routes/purchase.js`, montado em `routes/index.js`):
  - `GET /events/:id/buy` (`requireRole('participant')`; visitante → `/login?next=…`): 404 "Evento não encontrado" se rascunho/cancelado/inexistente; sem vaga → página com **"Ingressos esgotados"** (sem formulário); senão formulário (`name=cardNumber`, botão "Comprar").
  - `POST /events/:id/buy`: remove espaços/hífens do cartão; `invalid_request` → 422 "Número do cartão inválido: informe 16 dígitos"; `event_not_available` → 404; `sold_out` → 409 com "Ingressos esgotados"; ok → 302 `/my-tickets`.
  - `GET /my-tickets` (`requireRole('participant')`): uma linha por ingresso: `<tr data-testid="ticket-row">` com nome do evento, `<td data-testid="ticket-status">` (rótulo em português) e `<td data-testid="ticket-code">` (código).
- Compras da vitrine gravam `user_id` e `buyer_email` da conta; `channel='storefront'`.
- **R07**: ver PRD §1. Prova em teste: `worker_threads` (≥10 threads, 30 chamadas) abrindo **conexões distintas** ao mesmo arquivo, lotação 5, 2+ rodadas em eventos novos ⇒ exatamente 5 `ok` e 25 `sold_out`; ocupadas ≤ lotação.

## Interfaces consumidas
F01: `tx`, `openDb`, `seats`, `ids`, `requireRole`, `views`, helpers de teste, `background.js`. Não depende de código da F02: os testes criam eventos com `insertEvent` (SQL direto).
