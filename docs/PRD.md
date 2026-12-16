# PRD — Catraca MVP

Fonte: [`docs/BRIEF.md`](BRIEF.md) (brief da fundadora, regras R01–R13). Este PRD divide o brief em features que se conectam por **Provides/Consumes** explícitos, com critérios cross-feature para cada dependência.

## 1. Decisões globais (valem para todas as features)

| Tema | Decisão |
|---|---|
| Stack | Node 24 + Express, renderização HTML no servidor, SQLite via `node:sqlite` (sem dependência nativa). Um único processo/serviço. |
| Endereços | Produto e API de parceiros no mesmo serviço: `$WEB = $API = http://localhost:3000`. |
| Dinheiro | Inteiro em centavos (`price_cents`). Exibição `R$ 1.234,56` (espaço comum). |
| Datas | `starts_at` em epoch ms; entrada `datetime-local` interpretada em `-03:00` fixo; API devolve ISO com `-03:00`. |
| IDs | `evt_xxxxxxxx`, `tkt_xxxxxxxx` (8 hex aleatórios). Código do ingresso: 8 caracteres `A-Z2-9` sem ambíguos, único. |
| Esquema de dados | Único, definido pela F01 (`users`, `sessions`, `events`, `tickets`). Nenhuma outra feature altera o esquema (evita conflito de migração em waves paralelas). |
| Gateway | Simulado; resultado e instante de resposta são gravados no ingresso na compra (`gateway_outcome`, `gateway_due_at`); um worker resolve os vencidos com `UPDATE … WHERE status='pending'` (sem efeito sobre cancelado/estornado). `GATEWAY_DELAY_SCALE` (padrão 1) só acelera testes. |
| R07 | `BEGIN IMMEDIATE` + contagem de ocupadas + `INSERT` na mesma transação; provado com várias conexões concorrentes ao mesmo arquivo (worker_threads) e com rajada HTTP. |
| Interface | Textos exatos do brief; elementos de painel com `data-testid` (ver F07). |

## 2. Features

| ID | Nome | Wave | Regras |
|---|---|---|---|
| F01 | Fundação, contas e harness | 1 | R05 (helper), R13 (base) |
| F02 | Eventos e página de gestão | 2 | R01, R02, R03, R04, R13 |
| F03 | Compra, vagas e gateway | 2 | R05, R06, R07, R08, R09 |
| F04 | API de parceiros | 3 | R02, R05, R06, R07 |
| F05 | Check-in | 3 | R10 |
| F06 | Cancelamento | 3 | R11 |
| F07 | Painel | 4 | R12 |

### Provides / Consumes

| Feature | Provê | Consome |
|---|---|---|
| **F01** | `P1.1` app Express + `src/routes/index.js` (registro de routers); `P1.2` esquema SQLite; `P1.3` contas/sessão: `/signup`, `/login`, `/logout`, `loadUser`, `requireRole(role)`; `P1.4` libs: `ids`, `money`, `time`, `views` (layout/escape), `seats` (`occupiedSeats`, `availableSeats` — R05); `P1.5` seed idempotente; `P1.6` harness (`scripts/up.sh`, `down.sh`, `gates.sh`, Docker, AGENTS.md); `P1.7` config (`PORT`, `DB_PATH`, `PARTNER_API_KEY`, `GATEWAY_DELAY_SCALE`); `P1.8` helpers de teste (`test/helpers.js`) | — |
| **F02** | `P2.1` `services/events.js` (`createEvent`, `updateEvent`, `publishEvent`, `getEvent`, `listPublishedEvents`, `listEventsByOrganizer`); `P2.2` rotas do organizador (`/organizer/events`, `/new`, `/:id`, `/:id/edit`, `/:id/publish`); `P2.3` registro de seções da página de gestão (`src/manage/registry.js`); `P2.4` vitrine `GET /` e `GET /events/:id`; `P2.5` guarda de propriedade (R13) `loadOwnedEvent` | F01: P1.2, P1.3, P1.4 (`seats`, `views`, `money`, `time`) |
| **F03** | `P3.1` `services/tickets.js` (`purchaseTicket`, `getTicket`, `listTicketsByUser`); `P3.2` gateway + worker (`services/gateway.js`, `startGatewayWorker`); `P3.3` `GET/POST /events/:id/buy`; `P3.4` `GET /my-tickets` | F01: P1.2, P1.3, P1.4 (`seats`, `ids`), P1.7, P1.8 |
| **F04** | `P4.1` `GET /api/partner/events`; `P4.2` `POST /api/partner/events/:id/purchases`; `P4.3` `GET /api/partner/tickets/:id`; `P4.4` autenticação por `X-Api-Key` | F02: P2.1 (`listPublishedEvents`); F03: P3.1; F01: P1.4, P1.7 |
| **F05** | `P5.1` `services/checkin.js` (`checkIn`); `P5.2` `POST /organizer/events/:id/checkin`; `P5.3` seção "Check-in" na gestão | F02: P2.3, P2.5; F03: P3.1 (tickets confirmados); F01: P1.2 |
| **F06** | `P6.1` `services/cancel.js` (`cancelEvent`); `P6.2` `POST /organizer/events/:id/cancel`; `P6.3` seção "Cancelamento" na gestão; `P6.4` bloqueio de edição/republicação de cancelado | F02: P2.1 (`updateEvent`/`publishEvent` rejeitam cancelado), P2.3, P2.5; F03: P3.2 (guarda de resposta tardia), P3.1 |
| **F07** | `P7.1` seção "Painel" na gestão com 6 números (`data-testid`) | F02: P2.3; F03: P3.1 (preço vigente por ingresso); F05: `checked_in`; F06: `refunded`; F01: P1.4 (`seats`, `money`) |

### Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
  F02 --> F07
  F03 --> F07
  F05 --> F07
  F06 --> F07
```

### Waves

| Wave | Features | Execução |
|---|---|---|
| 1 | F01 | sequencial |
| 2 | F02 ∥ F03 | **paralela** (worktrees + PRs) |
| 3 | F04 ∥ F05 ∥ F06 | **paralela** (worktrees + PRs) |
| 4 | F07 | sequencial |

Depois da wave 4: Fluxo do avaliador completo na `main`, a partir de clone limpo (`docs/avaliacoes-finais/`).

## 3. Critérios de aceite

IDs `Fxx-Ayy` = critério da feature; `X-nn` = cross-feature (cobre uma aresta do grafo). Entre parênteses, as regras do brief.

### F01 — Fundação, contas e harness
- **F01-A1** Em clone limpo, `./scripts/up.sh` deixa `$WEB` acessível com a seed carregada, sem outro passo.
- **F01-A2** `./scripts/down.sh` encerra tudo que a subida iniciou (porta 3000 não responde; nenhum container do projeto em `docker ps`); subir de novo funciona e a seed roda sem erro, com as mesmas credenciais.
- **F01-A3** `./scripts/gates.sh` passa na `main` e roda os testes automatizados.
- **F01-A4** O produto sobe e vende em modo simulado sem nenhuma chave de pagamento.
- **F01-A5** `AGENTS.md` na raiz traz comandos de subir/derrubar/gates, regras e mapa dos artefatos; `CLAUDE.md` aponta para ele.
- **F01-A6** Participante cria conta (nome, e-mail, senha), entra e sai; e-mail duplicado, e-mail mal formado e senha curta (<6) são rejeitados.
- **F01-A7** Não existe cadastro de organizador: `/signup` só cria participante, mesmo com `role=organizer` no corpo. A seed cria 2 organizadores + 1 participante e pode rodar de novo (R13 base).
- **F01-A8** `occupiedSeats` = pendentes + confirmados; `availableSeats` = lotação − ocupadas, e 0 em evento cancelado (R05).
- **F01-A9** `requireRole`: visitante vai para `/login`; usuário de outro papel recebe 403 (R13 base).

### F02 — Eventos e página de gestão
- **F02-A1** Organizador cria evento com nome, data/hora, local, lotação inteira ≥1 e preço > 0; ele nasce **rascunho** (R01, R02).
- **F02-A2** Data de início no passado é rejeitada ao criar **e** ao editar; lotação <1/não inteira e preço ≤0/inválido são rejeitados (R01).
- **F02-A3** Rascunho não aparece em `/` nem em `/events/:id` (404); publicado aparece (R02).
- **F02-A4** Cada evento tem página de gestão em `/organizer/events/:id`, onde o organizador edita e publica (R04).
- **F02-A5** Reduzir a lotação abaixo das vagas ocupadas é rejeitado; aumentar é aceito (R03).
- **F02-A6** Mudar o preço não altera ingressos já vendidos (R03 — `tickets.price_cents` é cópia do preço no momento da compra).
- **F02-A7** Organizador só vê os próprios eventos na lista; abrir `/organizer/events/:id` de outro organizador responde 404 sem dados do evento (R13).
- **F02-A8** Visitante é redirecionado a `/login` e participante recebe 403 em qualquer `/organizer/*` (R13).
- **F02-A9** Vitrine `/events/:id` mostra "Ingressos esgotados" no lugar do link de compra quando as vagas disponíveis são 0 (R05, R07).
- **F02-A10** `updateEvent` e `publishEvent` rejeitam evento cancelado (R11 — barreira usada pela F06).

### F03 — Compra, vagas e gateway
- **F03-A1** A compra nasce `pending`, já ocupa vaga e é respondida sem esperar o gateway (< 1 s) (R06, R05).
- **F03-A2** Cartão final 0001: `confirmed` em até 5 s; em "Meus ingressos" aparecem evento, status (rótulo) e código (R06, R08, R09).
- **F03-A3** Gateway: 0002 recusa em 2–5 s; 0003 aprova em 30–40 s; 0004 recusa em 30–40 s; qualquer outro final recusa em 2–5 s. Recusa → `declined` e a vaga é liberada (R08, R05).
- **F03-A4** Compra pendente ocupa vaga até a resposta (R05, R06).
- **F03-A5** Sem vaga: vitrine exibe "Ingressos esgotados" (409), nada é criado (R07).
- **F03-A6** Com N conexões concorrentes (processos/threads) e lotação 5, exatamente 5 compras passam, em ≥2 rodadas, e ocupadas nunca excedem a lotação (R07).
- **F03-A7** Cartão sem 16 dígitos é rejeitado **antes** de criar ingresso (R06).
- **F03-A8** Código do ingresso é único, 8 caracteres (R09).
- **F03-A9** Resposta tardia do gateway não altera ingresso `cancelled`/`refunded` (R11).
- **F03-A10** O ingresso guarda o preço vigente na compra (`price_cents`) (R03, R12).
- **F03-A11** Compra de evento rascunho, cancelado ou inexistente é recusada com `event_not_available` (R02).
- **F03-A12** Pendentes são resolvidos pelo worker mesmo após reinício do processo (estado no banco).
- **F03-A13** Só participante logado compra pela vitrine; visitante é levado a `/login`.

### F04 — API de parceiros
- **F04-A1** Sem `X-Api-Key` ou com chave inválida, as três rotas respondem 401 `{"error":"unauthorized"}`.
- **F04-A2** `GET /api/partner/events` lista só publicados não cancelados, com `id,name,startsAt,priceCents,availableSeats` (R02, R05).
- **F04-A3** `POST …/purchases` responde 202 `{ticketId,code,status:"pending"}` (R06).
- **F04-A4** Erros da compra, nesta ordem após a chave: corpo inválido 422 `invalid_request`; evento inexistente/rascunho/cancelado 404 `event_not_available`; sem vaga 409 `sold_out` (R06, R07).
- **F04-A5** `GET /api/partner/tickets/:id` devolve `ticketId,code,eventId,status,checkedIn` de qualquer canal; inexistente 404 `ticket_not_found`.
- **F04-A6** Em dois eventos novos com lotação 5, 30 compras HTTP simultâneas dão exatamente 5×202 e 25×409 (R07).
- **F04-A7** Compra de parceiro não fica vinculada a conta de participante.

### F05 — Check-in
- **F05-A1** Na gestão, o organizador informa o código; a primeira situação verdadeira define a mensagem: "Ingresso inválido para este evento" → "Evento cancelado" → "Ingresso não confirmado" → "Ingresso já utilizado" → "Entrada liberada" (R10).
- **F05-A2** "Entrada liberada" marca `checked_in`; repetir o código dá "Ingresso já utilizado"; check-ins simultâneos do mesmo código liberam só um (R10).
- **F05-A3** Código de outro evento, inexistente, ou de ingresso de parceiro de outro evento: "Ingresso inválido para este evento" (R10).
- **F05-A4** Organizador não faz check-in em evento de outro organizador (404, sem alterar estado) (R13).
- **F05-A5** `checked_in` aparece como `checkedIn` na API de parceiros e check-in não altera `status` (R10, brief "Status do ingresso").

### F06 — Cancelamento
- **F06-A1** Organizador cancela evento **publicado**; é irreversível: não republica nem edita (R11).
- **F06-A2** Confirmados viram `refunded` e pendentes `cancelled` em até 10 s (na prática, na própria transação) (R11).
- **F06-A3** Resposta do gateway que chega depois não muda nenhum deles (R11).
- **F06-A4** Evento cancelado sai da vitrine e da API de parceiros e recusa compras (404 `event_not_available`) (R11, R02).
- **F06-A5** Vagas disponíveis de evento cancelado = 0 (R05).
- **F06-A6** Rascunho não pode ser cancelado; evento de outro organizador não pode ser cancelado (404) (R11, R13).

### F07 — Painel
- **F07-A1** A gestão mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita, Estornados, contando vitrine **e** API (R12).
- **F07-A2** Confirmados inclui os que passaram pelo check-in; Check-ins conta só confirmados com check-in (R12).
- **F07-A3** Receita = soma do preço pago pelos confirmados, com o preço vigente na compra de cada um (R03, R12).
- **F07-A4** Estornados conta `refunded`; receita não inclui estornados (R12, R11).
- **F07-A5** Vagas disponíveis segue R05 (0 em cancelado) (R05, R12).
- **F07-A6** O painel só aparece para o organizador dono (R13).

### Critérios cross-feature (um por aresta do grafo, mais a integração da wave 2)

| ID | Aresta | Critério |
|---|---|---|
| **X-01** | F01→F02 | Organizador da seed entra (F01), cria e edita evento na gestão (F02); `requireRole` bloqueia participante; `availableSeats` da F01 alimenta R03 e a vitrine. |
| **X-02** | F01→F03 | Participante criado na F01 compra pela F03; o ingresso usa `ids`, `seats` e o esquema da F01; helpers de teste da F01 rodam os testes da F03. |
| **X-03** | F02→F04 | Evento publicado pela F02 aparece na listagem da API com `availableSeats` e `priceCents` corretos; rascunho não aparece; após editar lotação/preço, a API reflete (R02, R03). |
| **X-04** | F03→F04 | Compra pela API usa `purchaseTicket` da F03: nasce `pending`, vira `confirmed`/`declined` pelo gateway, ocupa/libera vaga e é consultável em `GET /tickets/:id` (R06, R08). |
| **X-05** | F02→F05 | A seção de check-in aparece na gestão do dono (registro da F02) e a guarda de propriedade bloqueia outro organizador (R04, R13). |
| **X-06** | F03→F05 | Ingresso comprado pela vitrine (`confirmed`) → "Entrada liberada"; `pending`/`declined` → "Ingresso não confirmado"; código de parceiro funciona igual (R10). |
| **X-07** | F02→F06 | O botão de cancelar aparece na gestão (F02); depois do cancelamento `updateEvent`/`publishEvent` da F02 rejeitam e a vitrine devolve 404 (R11). |
| **X-08** | F03→F06 | Cancelar com um ingresso `confirmed` e um `pending` (cartão lento) → `refunded`/`cancelled`; a resposta tardia do gateway da F03 não os altera; compra posterior recusada (R11). |
| **X-09** | F02→F07 | O painel é renderizado dentro da gestão pelo registro da F02 e só para o dono (R04, R12, R13). |
| **X-10** | F03→F07 | Mudar preço de R$100 para R$150 entre duas compras: receita soma R$100 + R$150 (preço vigente por ingresso) (R03, R12). |
| **X-11** | F05→F07 | Após um check-in, "Check-ins" sobe para 1 e "Confirmados" não cai (R12). |
| **X-12** | F06→F07 | Após cancelar, "Estornados" conta os estornados e "Receita" e "Confirmados" zeram; vagas = 0 (R11, R12). |
| **X-13** | F02∥F03 | (integração da wave 2) Evento publicado na F02 é comprável na F03; ao esgotar, `/events/:id` da F02 mostra "Ingressos esgotados"; reduzir a lotação abaixo das ocupadas (F02) considera pendentes+confirmados criados pela F03 (R03, R05, R07). |

### Cobertura das regras

| Regra | Critérios |
|---|---|
| R01 | F02-A1, F02-A2 |
| R02 | F02-A3, F03-A11, F04-A2, F06-A4, X-03 |
| R03 | F02-A5, F02-A6, F03-A10, F07-A3, X-10, X-13 |
| R04 | F02-A4, X-05, X-09 |
| R05 | F01-A8, F02-A9, F03-A1, F03-A3, F03-A4, F04-A2, F06-A5, F07-A5 |
| R06 | F03-A1, F03-A2, F03-A7, F04-A3, F04-A4, X-04 |
| R07 | F02-A9, F03-A5, F03-A6, F04-A4, F04-A6, X-13 |
| R08 | F03-A2, F03-A3, X-04 |
| R09 | F03-A2, F03-A8 |
| R10 | F05-A1 … F05-A5, X-06 |
| R11 | F02-A10, F03-A9, F06-A1 … F06-A4, F06-A6, X-07, X-08, X-12 |
| R12 | F07-A1 … F07-A5, X-09, X-10, X-11, X-12 |
| R13 | F01-A7, F01-A9, F02-A7, F02-A8, F05-A4, F06-A6, F07-A6, X-05, X-09 |

## 4. Fora de escopo
Deploy e qualquer ambiente além do local; gateway real, e-mail e notificações; app mobile e qualidade visual; cadastro de organizador pelo produto; mais de um ingresso por compra, mapa de assentos, cancelamento/transferência de ingresso pelo participante; atualização em tempo real (recarregar a página basta); tratamento de fuso (usa `-03:00` fixo); proteção CSRF e recuperação de senha (MVP local).

## 5. Fluxo de trabalho
Spec → plano → contrato (por feature, em `docs/features/Fxx-*/`) → implementação em branch/worktree por agente → PR → avaliação por agente separado contra o contrato (relatório novo e imutável a cada avaliação) → correção e reavaliação até aprovar tudo → estado em `docs/estado.json`.
