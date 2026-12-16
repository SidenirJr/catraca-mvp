# Contrato — F03 Compra, vagas e gateway

## Pré-requisitos de ambiente
Repo na `main`/branch com F01 (e F02 para os itens marcados *int*). Servidor local: `PORT=3103 DB_PATH=/tmp/f03.db node src/server.js &` (**sem** `GATEWAY_DELAY_SCALE`: itens de tempo usam o modo padrão). Para ter evento publicado antes da F02: `sqlite`/`node -e` com `node:sqlite` inserindo em `events`, ou a gestão da F02 se já na main. Participante: criar conta em `/signup`; jar de cookies com `curl -c/-b`.

## Itens
| Item | Como verificar | Esperado |
|---|---|---|
| **C01** | Participante: `POST /events/{id}/buy` com `cardNumber=4000000000000001` medindo tempo; `GET /my-tickets` imediatamente | resposta < 1 s (302 para `/my-tickets`); ingresso com status "pendente" |
| **C02** | Recarregar `/my-tickets` em ≤5 s após a compra com final 0001 | status "confirmado", com nome do evento e código de 8 caracteres |
| **C03** | Cartões `…0002`, `…0009`: aguardar 5 s; `…0004`: ainda "pendente" aos 25 s, "recusado" até 40 s; `…0003`: "pendente" aos 25 s, "confirmado" até 40 s | recusado/recusado/recusado/confirmado conforme a tabela do brief, nas janelas (medir com timestamps) |
| **C04** | Evento lotação 1: comprar com `…0004` (lento); `GET /events/{id}/buy` e nova compra por outro participante; aguardar 45 s e consultar disponibilidade | durante pendência: "Ingressos esgotados"/409; após 45 s o ingresso é "recusado" e a vaga volta (nova compra aceita) |
| **C05** | Evento lotação 1 já ocupado: `POST /events/{id}/buy` | 409 com "Ingressos esgotados"; nenhum ingresso novo em `/my-tickets` nem no banco |
| **C06** | `npm test` (ou `node --test test/concurrency.test.js`) | teste multi-conexão: 2 rodadas, lotação 5, 30 tentativas ⇒ 5 ok/25 sold_out por rodada; passa 3 execuções seguidas |
| **C07** | `POST /events/{id}/buy` com `cardNumber=123`, 17 dígitos, `abcd…` | 422; contagem de linhas em `tickets` inalterada |
| **C08** | Comprar 20 ingressos (lotação 20, scale rápido ou testes) e checar unicidade | 20 códigos distintos de 8 caracteres `[A-Z2-9]` |
| **C09** | Teste: ingresso `pending` com `gateway_due_at` vencido é movido para `cancelled`/`refunded` antes do tick; rodar `resolveDueTickets` | status permanece `cancelled`/`refunded` (e `pending` vencido vira confirmado/recusado) |
| **C10** | Comprar a R$100,00; mudar o preço do evento (SQL ou F02) para R$150,00; comprar de novo; `SELECT price_cents FROM tickets` | 10000 e 15000 |
| **C11** | Compra em evento `draft`, `cancelled` e id inexistente (HTTP: 404 página; serviço: `event_not_available`) | recusada, sem ingresso criado |
| **C12** | Teste: criar ingresso pendente com `gateway_due_at` no passado, subir um novo worker | ingresso resolvido sem outra ação (estado no banco) |
| **C13** | Visitante: `GET`/`POST /events/{id}/buy`; organizador A: `GET /events/{id}/buy` | visitante 302 `/login?next=…`; organizador 403 |
| **C14** | *int* (F02 na main): fluxo completo — organizador cria/publica, participante compra pela vitrine, evento esgota e `/events/{id}` mostra "Ingressos esgotados"; reduzir lotação abaixo das ocupadas é rejeitado | confere X-13 |
| **C15** | Participante novo (criado pela F01) compra e vê o próprio ingresso; outro participante não vê esse ingresso em `/my-tickets` | só o dono vê (X-02) |

## Mapeamento critério → itens
| Critério | Itens |
|---|---|
| F03-A1 | C01 |
| F03-A2 | C02 |
| F03-A3 | C03, C04 |
| F03-A4 | C04 |
| F03-A5 | C05 |
| F03-A6 | C06 |
| F03-A7 | C07 |
| F03-A8 | C08 |
| F03-A9 | C09 |
| F03-A10 | C10 |
| F03-A11 | C11 |
| F03-A12 | C12 |
| F03-A13 | C13 |
| X-02 | C15, C13 |
| X-04 (parte F03) | C01, C02, C03 — verificado ponta a ponta pela API no contrato da F04 |
| X-06 (parte F03) | C02 (ingresso confirmado) — "Entrada liberada" no contrato da F05 |
| X-08 (parte F03) | C09 |
| X-10 (parte F03) | C10 |
| X-13 | C14 |
