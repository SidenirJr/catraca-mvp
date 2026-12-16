# Spec — F05 Check-in

Critérios: F05-A1…A5, X-05, X-06. Wave 3. Regra: R10.

## Decisões técnicas
- `src/services/checkin.js`: `checkIn(db, {eventId, code}, now=Date.now())` → `{ok:boolean, message}`. Normaliza `code` com `trim().toUpperCase()`. Tudo em `tx(db, …)`; a primeira condição verdadeira, **nesta ordem**, define a mensagem:
  1. ingresso inexistente ou de outro evento → "Ingresso inválido para este evento"
  2. evento `cancelled` → "Evento cancelado"
  3. `status !== 'confirmed'` → "Ingresso não confirmado"
  4. `checked_in = 1` → "Ingresso já utilizado"
  5. senão `UPDATE tickets SET checked_in=1, checked_in_at=? WHERE id=? AND checked_in=0 AND status='confirmed'`; `changes===1` → "Entrada liberada" (`ok:true`); `changes===0` (corrida perdida) → "Ingresso já utilizado".
  O check-in **não** altera `status`.
- `src/routes/checkin.js`: `POST /organizer/events/:id/checkin` com `requireRole('organizer')` + `loadOwnedEvent` (F02); corpo `code`; responde 200 com `renderManagePage(req,res,{flash:{checkin:{ok,message}}})`.
- Seção "Check-in" (`src/manage/checkin.js`, `registerSection({id:'checkin', order:30})`): formulário `<input name="code" data-testid="checkin-code">` + botão "Fazer check-in"; resultado em `<p data-testid="checkin-result">mensagem</p>`. O campo continua disponível em evento cancelado (vale a ordem acima).
- Montagem: uma linha em `routes/index.js` e uma em `manage/index.js`.

## Interfaces consumidas
F02: `registerSection`, `renderManagePage`, `loadOwnedEvent`; F03: ingressos (`tickets`) criados por `purchaseTicket`; F01: `tx`, helpers de teste.
