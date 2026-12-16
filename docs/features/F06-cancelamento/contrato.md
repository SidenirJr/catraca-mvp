# Contrato — F06 Cancelamento

## Pré-requisitos de ambiente
Main (ou branch) com F01–F03. `PORT=3106 DB_PATH=/tmp/f06.db node src/server.js &` em modo **padrão** do gateway (o item C03 depende dos 30–40 s). Organizador A (dono) e B. Evento publicado lotação 5.

## Itens
| Item | Como verificar | Esperado |
|---|---|---|
| **C01** | A: `POST /organizer/events/{id}/cancel`; depois `POST …/edit`, `POST …/publish`, novo cancel | primeiro 302; edição/publicação 4xx (rejeitadas); segundo cancel 409; evento segue `cancelled` |
| **C02** | Comprar T6 (…0001, esperar `confirmed`) e T5 (…0003, `pending`); cancelar antes de 30 s; consultar ≤10 s | T6 `refunded`, T5 `cancelled` (esperado imediato) |
| **C03** | Esperar 45 s desde a compra de T5; consultar T5 e T6 | T5 continua `cancelled`, T6 `refunded` (resposta tardia ignorada) |
| **C04** | Vitrine sem login: `GET /` e `GET /events/{id}`; `POST /events/{id}/buy` como participante; API: lista e `POST …/purchases` (F04 na main) | ausente de `/`; detalhe 404; compra 404; API lista sem ele e compra 404 `event_not_available` |
| **C05** | `availableSeats` do evento cancelado (teste de `seats`/SQL) | 0 mesmo com ingressos antigos |
| **C06** | A tenta cancelar rascunho; B tenta cancelar evento de A | rascunho: 409 e continua `draft`; B: 404 e evento de A continua `published` |
| **C07** | Gestão do evento cancelado (dono): `GET /organizer/events/{id}` | contém "Evento cancelado"; **não** contém formulário de edição nem botão "Cancelar evento" |
| **C08** | `npm test`/`node --test test/cancel.test.js` | passam (inclui guarda tardia com tempo simulado) |

## Mapeamento critério → itens
| Critério | Itens |
|---|---|
| F06-A1 | C01 |
| F06-A2 | C02 |
| F06-A3 | C03, C08 |
| F06-A4 | C04 |
| F06-A5 | C05 |
| F06-A6 | C06 |
| X-07 | C01, C04, C07 |
| X-08 | C02, C03 |
