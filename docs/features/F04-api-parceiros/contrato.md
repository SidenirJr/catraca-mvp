# Contrato — F04 API de parceiros

## Pré-requisitos de ambiente
Main (ou branch) com F01–F03. `PORT=3104 DB_PATH=/tmp/f04.db node src/server.js &` em modo padrão do gateway. `KEY=catraca-parceiro-dev-key`, `API=http://localhost:3104`. Evento publicado criado pelo organizador A (UI/F02) ou SQL.

## Itens
| Item | Como verificar | Esperado |
|---|---|---|
| **C01** | As 3 rotas: sem cabeçalho e com `X-Api-Key: errada` (`curl -si`) | 401 e corpo exatamente `{"error":"unauthorized"}` (6 chamadas) |
| **C02** | Evento rascunho e evento publicado (lotação 2, R$100): `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events` | só o publicado; chaves `id,name,startsAt,priceCents,availableSeats`; `priceCents:10000`, `availableSeats:2`; `startsAt` termina em `-03:00` |
| **C03** | `POST …/purchases` com `{"buyerEmail":"t2@example.com","cardNumber":"4000000000000004"}` | HTTP 202, `{"ticketId":"tkt_…","code":"XXXXXXXX","status":"pending"}`; listagem passa a `availableSeats:1` |
| **C04** | Ordem de erros: (a) corpo `{}`; (b) e-mail `abc`; (c) cartão `123`; (d) JSON malformado; (e) id inexistente com corpo válido; (f) rascunho; (g) esgotado; (h) inexistente **com** corpo inválido; (i) esgotado **com** corpo inválido | (a)–(d),(h),(i) 422 `invalid_request`; (e),(f) 404 `event_not_available`; (g) 409 `sold_out` |
| **C05** | `GET …/tickets/{id}` de ingresso comprado pela API e de outro comprado pela vitrine (F03); depois de um check-in (F05, se na main) ; id `tkt_nope` | 200 `{ticketId,code,eventId,status,checkedIn}` nos dois; `checkedIn:true` após check-in; inexistente 404 `{"error":"ticket_not_found"}` |
| **C06** | Rajada oficial em 2 eventos novos com lotação 5 (`seq 30 \| xargs -P 30 … \| sort \| uniq -c`) | exatamente `5 202` e `25 409` em ambos; repetir mais 1 vez em eventos novos |
| **C07** | Comprar pela API; entrar como participante da seed e ver `/my-tickets` | ingresso do parceiro **não** aparece; `tickets.user_id` nulo |
| **C08** | X-04: compra pela API com `…0001`; consultar o ticket em 0–5 s; com `…0004`, consultar em 0, 25 e 45 s | `pending` → `confirmed` ≤5 s; `pending` até ~30 s → `declined` ≤40 s; vaga volta (`availableSeats`) |
| **C09** | X-03: editar lotação 2→3 e preço R$100→R$150 pela gestão (F02); listar | `availableSeats` e `priceCents` refletem (3 / 15000) |

## Mapeamento critério → itens
| Critério | Itens |
|---|---|
| F04-A1 | C01 |
| F04-A2 | C02 |
| F04-A3 | C03 |
| F04-A4 | C04 |
| F04-A5 | C05 |
| F04-A6 | C06 |
| F04-A7 | C07 |
| X-03 | C02, C09 |
| X-04 | C03, C08 |
