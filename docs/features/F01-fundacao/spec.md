# Spec — F01 Fundação, contas e harness

Critérios: F01-A1…A9 (PRD §3). Wave 1. Regras: R05 (helper), R13 (base).

## Decisões técnicas
- **Runtime**: Node ≥22 (imagem `node:24-slim`), ESM (`"type":"module"`), única dependência de runtime: `express`. Testes com `node --test`. SQLite via `node:sqlite` (`DatabaseSync`).
- **Esquema** (arquivo `src/db.js`, `CREATE TABLE IF NOT EXISTS`, único e final — as outras features **não** o alteram):
  - `users(id TEXT PK, name, email UNIQUE COLLATE NOCASE, password_hash, role CHECK IN('participant','organizer'), created_at INT)`
  - `sessions(token TEXT PK, user_id, created_at INT)`
  - `events(id TEXT PK, organizer_id, name, starts_at INT /*epoch ms*/, location, capacity INT, price_cents INT, status CHECK IN('draft','published','cancelled') DEFAULT 'draft', created_at INT, cancelled_at INT NULL)`
  - `tickets(id TEXT PK, code TEXT UNIQUE, event_id, user_id TEXT NULL, buyer_email, channel CHECK IN('storefront','partner'), status CHECK IN('pending','confirmed','declined','cancelled','refunded'), price_cents INT /*preço vigente na compra*/, checked_in INT DEFAULT 0, checked_in_at INT NULL, gateway_outcome CHECK IN('approved','declined'), gateway_due_at INT /*epoch ms*/, created_at INT)`; índices `tickets(event_id,status)` e `tickets(status,gateway_due_at)`.
  - PRAGMAs: `journal_mode=WAL`, `busy_timeout=5000`, `foreign_keys=ON`.
- **Transação**: `tx(db, fn)` em `src/db.js` executa `BEGIN IMMEDIATE … COMMIT/ROLLBACK` (base da garantia de R07).
- **Módulos** (API estável consumida pelas outras features):
  - `src/config.js` → `loadConfig(env)` → `{port, dbPath, partnerApiKey, gatewayDelayScale}` (padrões: 3000, `./data/catraca.db`, `catraca-parceiro-dev-key`, 1).
  - `src/lib/ids.js` → `newId('evt'|'tkt'|'ses')`, `newCode()` (8 chars de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`).
  - `src/lib/money.js` → `formatBRL(cents)` ("R$ 1.234,56"), `parseBRL("100,00"|"100.00"|"100")` → centavos inteiros ou `null`.
  - `src/lib/time.js` → `parseLocalDateTime("2026-12-05T21:00")` → ms assumindo `-03:00`, ou `null`; `toIsoBr(ms)` → `"2026-12-05T21:00:00-03:00"`; `formatBr(ms)` → `"05/12/2026 21:00"`; `toInputValue(ms)` → `"2026-12-05T21:00"`.
  - `src/lib/views.js` → `esc(s)`, `layout({user,title,body})` (nav: Vitrine, Meus ingressos [participante], Área do organizador [organizador], Entrar/Cadastrar ou Sair), `send(res, status, html)`.
  - `src/lib/seats.js` → `occupiedSeats(db,eventId)` (pending+confirmed) e `availableSeats(db,event)` (0 se `event.status==='cancelled'`, senão `max(0, capacity-ocupadas)`).
  - `src/auth.js` → `hashPassword/verifyPassword` (scrypt), `createSession`, `loadUser(db)` (cookie `sid`, HttpOnly, SameSite=Lax → `req.user`), `requireRole(role)` (anônimo → 302 `/login?next=…`; outro papel → 403 HTML).
  - `src/routes/auth.js` → `GET/POST /signup` (só participante), `GET/POST /login` (`next` só caminho local), `POST /logout`.
  - `src/routes/index.js` → `registerRoutes(app, ctx)`; **ponto único** onde cada feature adiciona uma linha de montagem. Inclui `GET /organizer` (stub protegido por `requireRole('organizer')`, a F02 o substitui).
  - `src/background.js` → `startBackground(ctx)` devolve função `stop`; a F03 acrescenta o worker do gateway.
  - `src/app.js` → `createApp(ctx)`; `src/server.js` abre o banco, roda `seed`, sobe HTTP e `startBackground`; `GET /healthz` → `ok`.
  - `src/seed.js` → idempotente (`INSERT … ON CONFLICT DO NOTHING` por e-mail). Cria: organizador A `organizador.a@catraca.test` / `Organizador-A-123`, organizador B `organizador.b@catraca.test` / `Organizador-B-123`, participante `participante@catraca.test` / `Participante-123`. A seed **não** cria eventos.
- **Harness**: `Dockerfile` (multi-stage; imagem `node:24-slim`, `TZ=America/Sao_Paulo`), `docker-compose.yml` (serviço `app`, porta `${WEB_PORT:-3000}:3000`, volume nomeado `catraca-data` em `/data`, healthcheck `/healthz`), `scripts/up.sh` (`docker compose up -d --build --wait` e imprime endereços/credenciais), `scripts/down.sh` (`docker compose down --remove-orphans`; `-v` apaga os dados), `scripts/gates.sh` (build da imagem + `npm test` dentro do container + `node --check` em `src/**`), `AGENTS.md`, `CLAUDE.md` (aponta para AGENTS.md).
- **Helpers de teste** (`test/helpers.js`): `startTestApp({gatewayDelayScale})` → `{baseUrl, db, config, close}` (banco temporário, sem seed de eventos, usa `startBackground`); `insertUser(db,{role,...})`; `insertEvent(db,overrides)` (padrão: publicado, daqui 30 dias, lotação 10, R$ 100,00); `insertTicket(db,overrides)`; `login(baseUrl,email,password)` → cookie; `http(baseUrl,cookie)` → `{get,post,postJson}` sem seguir redirects.

## Fora do escopo desta feature
Rotas de eventos, compra, API de parceiros, check-in, cancelamento e painel.
