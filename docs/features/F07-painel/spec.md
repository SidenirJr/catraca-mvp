# Spec — F07 Painel

Critérios: F07-A1…A6, X-09, X-10, X-11, X-12. Wave 4. Regra: R12.

## Decisões técnicas
- `src/services/dashboard.js`: `getDashboard(db, event)` → `{confirmed, pending, checkins, available, revenueCents, refunded}`, calculado por consultas ao banco (sem cache), contando vitrine e API (todos os `channel`):
  - `confirmed` = `COUNT(status='confirmed')` (inclui check-in)
  - `pending` = `COUNT(status='pending')`
  - `checkins` = `COUNT(status='confirmed' AND checked_in=1)`
  - `available` = `availableSeats(db, event)` (F01; 0 se cancelado)
  - `revenueCents` = `SUM(price_cents)` dos `confirmed` — o `price_cents` **do ingresso** (preço vigente na compra), nunca o do evento
  - `refunded` = `COUNT(status='refunded')`
- Seção "Painel" (`src/manage/dashboard.js`, `registerSection({id:'panel', order:10})`) renderizada na gestão **do dono** (herdado de `loadOwnedEvent`). Marcação: cada número em `<strong data-testid="panel-…">` com rótulo ao lado:
  `panel-confirmed` (Confirmados), `panel-pending` (Pendentes), `panel-checkins` (Check-ins), `panel-available` (Vagas disponíveis), `panel-revenue` (Receita, `formatBRL`, ex. "R$ 350,00"), `panel-refunded` (Estornados).
- Montagem: uma linha em `manage/index.js`. Sem rota nova.

## Interfaces consumidas
F02 `registerSection`, `loadOwnedEvent`; F03 `tickets.price_cents`; F05 `checked_in`; F06 `refunded`; F01 `seats`, `money`.
