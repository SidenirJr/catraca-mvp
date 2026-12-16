# Contrato — F05 Check-in

## Pré-requisitos de ambiente
Main (ou branch) com F01–F03. `PORT=3105 DB_PATH=/tmp/f05.db GATEWAY_DELAY_SCALE=0.02 node src/server.js &` (rápido) — itens marcados *real* usam o gateway padrão. Eventos/ingressos preparados via UI/F02/F03 ou SQL. Jars: organizador A e B.

## Itens
| Item | Como verificar | Esperado |
|---|---|---|
| **C01** | Dono: `POST /organizer/events/{id}/checkin` com `code=` (a) confirmado; (b) o mesmo de novo; (c) pendente; (d) recusado; (e) `ZZZZZZZZ`; (f) código em minúsculas de ingresso confirmado de outro ticket | (a) "Entrada liberada"; (b) "Ingresso já utilizado"; (c),(d) "Ingresso não confirmado"; (e) "Ingresso inválido para este evento"; (f) "Entrada liberada" |
| **C02** | Código de ingresso de **outro evento** do mesmo organizador | "Ingresso inválido para este evento" |
| **C03** | Evento cancelado (via F06 se na main; ou SQL `status='cancelled'` e tickets `refunded`): código válido, código inexistente | válido → "Evento cancelado"; inexistente → "Ingresso inválido para este evento" |
| **C04** | Disparar 10 check-ins simultâneos do mesmo código confirmado | exatamente uma resposta "Entrada liberada", as outras "Ingresso já utilizado" |
| **C05** | Organizador B `POST /organizer/events/{id de A}/checkin` com código válido; depois A consulta o ingresso | 404 sem dados; `checked_in` continua 0 |
| **C06** | Depois do check-in: status do ticket e (F04 na main) `GET /api/partner/tickets/{id}` | `status:"confirmed"`, `checkedIn:true` |
| **C07** | *X-06*: compra pela vitrine (…0001) e pela API (…0001) → após confirmar, check-in dos dois; ingresso lento (…0003/…0004) ainda pendente | confirmados "Entrada liberada"; pendente "Ingresso não confirmado" |
| **C08** | *X-05*: `GET /organizer/events/{id}` (dono) contém `data-testid="checkin-code"`; do B → 404; participante → 403 | conforme |
| **C09** | `npm test`/`node --test test/checkin.test.js` | passam, cobrindo a ordem R10 |

## Mapeamento critério → itens
| Critério | Itens |
|---|---|
| F05-A1 | C01, C03, C09 |
| F05-A2 | C01, C04 |
| F05-A3 | C01, C02 |
| F05-A4 | C05 |
| F05-A5 | C06 |
| X-05 | C08, C05 |
| X-06 | C07 |
