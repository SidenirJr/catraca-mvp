# Contrato — F02 Eventos e página de gestão

## Pré-requisitos de ambiente
Repo na `main` (ou branch) com F01. Subir local: `cd $R && PORT=3102 DB_PATH=/tmp/f02.db node src/server.js &` (Node ≥22). Credenciais da seed no README. Datas dos eventos: ≥ 1 mês à frente (`2027-…` ou relativo). Helpers: `curl -c/-b` com jar por usuário; formulários via `application/x-www-form-urlencoded`.

## Itens
| Item | Como verificar | Esperado |
|---|---|---|
| **C01** | Organizador A: `POST /organizer/events` com todos os campos válidos (lotação 2, preço `100,00`); `GET /organizer/events` | 302 para `/organizer/events/{id}`; evento listado com rótulo "rascunho" |
| **C02** | A cria com: data de ontem; lotação `0`; lotação `1.5`; preço `0`; preço `abc`; nome vazio | cada uma 422/4xx com mensagem; nada criado (lista não cresce) |
| **C03** | Sem login: `GET /` e `GET /events/{rascunho}`; depois `POST …/publish` e repetir | rascunho: ausente em `/` e 404 em `/events/{id}`; publicado: presente em `/` e 200 no detalhe |
| **C04** | A abre `GET /organizer/events/{id}` | 200, com formulário de edição e botão "Publicar" (rascunho), endereço próprio por evento |
| **C05** | Com 2 ingressos `pending`+`confirmed` (inseridos por `insertTicket` no DB de teste ou via compra F03 se já na main): editar lotação para 1; depois para 3 | lotação 1 rejeitada ("menor que as vagas ocupadas"); 3 aceita |
| **C06** | Editar preço de `100,00` para `150,00`; consultar `tickets.price_cents` já existentes e `events.price_cents` | tickets antigos permanecem 10000; evento passa a 15000 |
| **C07** | B: `GET /organizer/events` e `GET /organizer/events/{id de A}`, `POST …/edit`, `POST …/publish` | lista de B sem o evento de A; as demais 404 sem nome/números do evento; nada alterado |
| **C08** | Anônimo e participante da seed: `GET /organizer`, `/organizer/events`, `/organizer/events/new`, `/organizer/events/{id}` | anônimo 302→`/login`; participante 403 |
| **C09** | Evento publicado com lotação 1 e um ingresso `pending`: `GET /events/{id}` | contém "Ingressos esgotados" e **não** contém `data-testid="buy-link"`; com vaga mostra o link |
| **C10** | Em evento `cancelled` (UPDATE direto no DB de teste ou após F06): `updateEvent`/`publishEvent` por teste unitário e `POST …/edit`; `GET /events/{id}`; `GET /` | edição/publicação rejeitadas; detalhe 404; ausente em `/` |
| **C11** | Editar data para o passado em evento existente | rejeitado (422) |
| **C12** | Integração (X-13), com F03 na main: publicar evento lotação 2 na F02, comprar 2 pela vitrine/F03, abrir `/events/{id}` e tentar reduzir lotação para 1 | detalhe mostra "Ingressos esgotados"; redução rejeitada |
| **C13** | Seções: `grep registerSection src/manage/registry.js`; gestão renderiza seções registradas (ver teste) | existe `registerSection`/`renderSections`; teste registra uma seção e ela aparece na gestão do dono, não na de outro |

## Mapeamento critério → itens
| Critério | Itens |
|---|---|
| F02-A1 | C01 |
| F02-A2 | C02, C11 |
| F02-A3 | C03 |
| F02-A4 | C04 |
| F02-A5 | C05 |
| F02-A6 | C06 |
| F02-A7 | C07 |
| F02-A8 | C08 |
| F02-A9 | C09 |
| F02-A10 | C10 |
| X-01 | C01 (login da seed → criar/editar), C08, C05 (`availableSeats`/ocupadas da F01) |
| X-03 (parte F02) | C03 (publicado/rascunho), C05, C06 — a listagem da API é verificada no contrato da F04 |
| X-05 (parte F02) | C07, C13 |
| X-07 (parte F02) | C10 |
| X-09 (parte F02) | C13 |
| X-13 | C12 |
