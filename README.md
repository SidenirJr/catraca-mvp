# Catraca — MVP de venda de ingressos (construído em modo agente)

Ingressos para eventos pequenos (shows em bar, workshops, meetups). Brief e regras R01–R13 em [`docs/BRIEF.md`](docs/BRIEF.md).

## Como rodar
**Pré-requisitos:** Linux ou macOS, Docker (com `docker compose`), Git. (Node.js só é necessário para `npm test` local.)

| Ação | Comando |
|---|---|
| Subir (build, seed e espera ficar saudável) | `./scripts/up.sh` |
| Derrubar (`-v` também apaga os dados) | `./scripts/down.sh` |
| Gates (sintaxe + testes automatizados, em Docker) | `./scripts/gates.sh` |

## Endereços
- Produto (`$WEB`): <http://localhost:3000>
- API de parceiros (`$API`): <http://localhost:3000> (rotas em `/api/partner/*`)
- Outra porta: `WEB_PORT=3010 ./scripts/up.sh`

## Credenciais (seed, idempotente)
| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `Organizador-A-123` |
| Organizador B | `organizador.b@catraca.test` | `Organizador-B-123` |
| Participante | `participante@catraca.test` | `Participante-123` |
| Chave de parceiro (`X-Api-Key`) | `catraca-parceiro-dev-key` | — |

Participantes novos se cadastram em `/signup`. Organizadores só existem via seed.

## Mapa dos artefatos
| Artefato | Caminho |
|---|---|
| PRD | [`docs/PRD.md`](docs/PRD.md) |
| AGENTS.md / CLAUDE.md | [`AGENTS.md`](AGENTS.md) / [`CLAUDE.md`](CLAUDE.md) |
| Estado do projeto | [`docs/estado.json`](docs/estado.json) |
| F01 Fundação, contas e harness | [`docs/features/F01-fundacao/`](docs/features/F01-fundacao) |
| F02 Eventos e gestão | [`docs/features/F02-eventos/`](docs/features/F02-eventos) |
| F03 Compra, vagas e gateway | [`docs/features/F03-compra/`](docs/features/F03-compra) |
| F04 API de parceiros | [`docs/features/F04-api-parceiros/`](docs/features/F04-api-parceiros) |
| F05 Check-in | [`docs/features/F05-checkin/`](docs/features/F05-checkin) |
| F06 Cancelamento | [`docs/features/F06-cancelamento/`](docs/features/F06-cancelamento) |
| F07 Painel | [`docs/features/F07-painel/`](docs/features/F07-painel) |

Cada pasta de feature tem `spec.md`, `plano.md`, `contrato.md` e `avaliacoes/` (relatórios).

## PRs da entrega em waves
| Wave | Feature | PR |
|---|---|---|
| 2 (paralela) | F02 Eventos e gestão | [#1](https://github.com/SidenirJr/catraca-mvp/pull/1) |
| 2 (paralela) | F03 Compra, vagas e gateway | [#2](https://github.com/SidenirJr/catraca-mvp/pull/2) |
| 3 (paralela) | F05 Check-in | [#3](https://github.com/SidenirJr/catraca-mvp/pull/3) |
| 3 (paralela) | F06 Cancelamento | [#4](https://github.com/SidenirJr/catraca-mvp/pull/4) |
| 3 (paralela) | F04 API de parceiros | [#5](https://github.com/SidenirJr/catraca-mvp/pull/5) |
| 4 | F07 Painel | [#6](https://github.com/SidenirJr/catraca-mvp/pull/6) |

Waves 2 e 3 foram implementadas por agentes simultâneos, cada um na sua worktree/branch; os conflitos de montagem (`src/routes/index.js`, `src/manage/index.js`) foram resolvidos no merge. A F01 (wave 1) foi feita direto na `main`.

## Decisões
- **Stack:** Node 24 + Express, HTML renderizado no servidor, SQLite (`node:sqlite`, sem módulo nativo). Um único serviço e um único `docker compose up`; sem dependências além do `express`.
- **R07 (lotação sob concorrência):** a compra roda numa transação `BEGIN IMMEDIATE` (lock de escrita antes de ler): contar vagas ocupadas e inserir o ingresso são atômicos, inclusive entre conexões/processos distintos. Provado por testes com `worker_threads` (conexões separadas ao mesmo arquivo) e por rajadas HTTP de 30 compras em eventos novos, repetidas.
- **Gateway assíncrono:** a compra grava o resultado e o instante de resposta (`gateway_outcome`, `gateway_due_at`) e responde `pending` na hora. Um worker (a cada 250 ms) resolve os vencidos com um único `UPDATE … WHERE status='pending'`; a guarda impede que resposta tardia mude ingresso cancelado/estornado (R11). Estado no banco: sobrevive a reinício. `GATEWAY_DELAY_SCALE` só acelera testes; o modo padrão segue os atrasos do brief.
- **Avaliação isolada:** cada feature foi avaliada contra o seu `contrato.md` por um subagente novo (contexto vazio) que nunca viu a implementação, rodando o produto de um checkout do commit avaliado; cada avaliação gera um relatório novo e imutável em `avaliacoes/`.

## Regras de entrega
Um projeto por repositório; os PRs da wave paralela permanecem visíveis no GitHub.
