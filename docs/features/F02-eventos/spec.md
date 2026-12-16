# Spec — F02 Eventos e página de gestão

Critérios: F02-A1…A10, X-01, X-03, X-05, X-07, X-09, X-13 (parte F02). Wave 2 (paralela à F03). Regras: R01, R02, R03, R04, R13.

## Decisões técnicas
- **`src/services/events.js`** (usa só `db` + libs da F01; sem Express):
  - `createEvent(db, organizerId, input)` / `updateEvent(db, organizerId, eventId, input)` → `{ok:true,event}` ou `{ok:false,errors:{campo:mensagem}}` / `{ok:false,code:'not_found'|'cancelled'}`. `input`: `{name, startsAt (string datetime-local), location, capacity, price}` (strings do formulário).
  - Validação (R01): nome e local não vazios; `startsAt` parseável **e** `> Date.now()` (também na edição); `capacity` inteiro ≥1 (`/^\d+$/`); `price` via `parseBRL` > 0.
  - Edição (R03): rejeita `capacity < occupiedSeats(db,id)` (erro `capacity`, mensagem "Lotação menor que as vagas ocupadas (N)"); aumentar é aceito; mudar preço só altera `events.price_cents` (tickets guardam o próprio `price_cents`). Evento `cancelled` → `{ok:false, code:'cancelled'}` (R11). A leitura de ocupadas e o `UPDATE` ficam em `tx(db, …)`.
  - `publishEvent(db, organizerId, eventId)`: só `draft → published`; cancelado → `{ok:false,code:'cancelled'}`; já publicado → `{ok:false,code:'already_published'}`.
  - `getEvent(db,id)`, `getOwnedEvent(db,organizerId,id)`, `listEventsByOrganizer(db,organizerId)`, `listPublishedEvents(db)` (`status='published'`, ordenado por `starts_at`).
- **Rotas do organizador** (`src/routes/organizer.js`, tudo atrás de `requireRole('organizer')`):
  - `GET /organizer` → redirect `/organizer/events` (substitui o stub da F01); `GET /organizer/events` (lista só os do organizador logado, com link para a gestão); `GET /organizer/events/new` e `POST /organizer/events` (cria rascunho, 302 para a gestão; erro → 422 re-renderiza com mensagens).
  - `GET /organizer/events/:id` = **página de gestão** (R04); `POST /organizer/events/:id/edit`; `POST /organizer/events/:id/publish`.
  - **Guarda de propriedade (R13)** `loadOwnedEvent` (em `src/manage/owned.js`, exportada para F05/F06): middleware das rotas `:id` que depende de `requireRole('organizer')`; evento inexistente **ou de outro organizador** → 404 "Evento não encontrado", sem nenhum dado do evento; em caso de sucesso define `req.event`.
- **Registro de seções da gestão** (`src/manage/registry.js`): `registerSection({id, order, render})` e `renderSections(ctx)`; `render({db, event, user, req, flash}) → html`, onde `flash` é um objeto `{[idDaSeção]: valor}` que o handler de um POST passa para a seção correspondente (ex.: mensagem do check-in). A página de gestão mostra: cabeçalho (nome, status rótulo: rascunho/publicado/cancelado), formulário de edição (ausente se cancelado), botão "Publicar" (só rascunho) e, depois, as seções registradas por ordem (`order` crescente). Arquivo `src/manage/index.js` importa os módulos de seção — **uma linha por feature** (F05, F06, F07 acrescentam as suas).
- **`src/manage/page.js`** exporta `renderManagePage(req, res, {status=200, flash={}, errors={}, values={}})`: renderiza a gestão completa (também usada pelos POSTs de F05/F06/F07 para responder com a mensagem na mesma página).
- **Vitrine**: `GET /` lista publicados (nome, data, local, preço, link para `/events/:id`); `GET /events/:id` só para `published` (senão 404); mostra nome, data, local, preço, vagas disponíveis (`availableSeats`) e, se >0, o link `<a data-testid="buy-link" href="/events/:id/buy">Comprar ingresso</a>`, se 0 o texto **"Ingressos esgotados"** no lugar do link. (A página `/events/:id/buy` pertence à F03.)
- Montagem: uma linha em `src/routes/index.js` para `storefront` e `organizer`.
- Formulários: campos `name`, `startsAt` (`type=datetime-local`), `location`, `capacity`, `price`; botões "Criar evento", "Salvar alterações", "Publicar".

## Interfaces consumidas
F01: `tx`, `seats`, `money`, `time`, `ids`, `views`, `requireRole`, helpers de teste. A F02 **não** depende de código da F03.
