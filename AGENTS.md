# AGENTS.md — porta de entrada dos agentes

Catraca: venda de ingressos para eventos pequenos. Brief: `docs/BRIEF.md` (regras R01–R13). Leia `docs/PRD.md` e a pasta da sua feature antes de tocar em código.

## Comandos
| O quê | Comando |
|---|---|
| Subir tudo (build + seed + espera saúde) | `./scripts/up.sh` → `http://localhost:3000` |
| Derrubar tudo (`-v` apaga dados) | `./scripts/down.sh` |
| Gates (sintaxe + testes, em Docker) | `./scripts/gates.sh` |
| Testes rápidos locais (Node ≥22) | `npm ci && npm test` |
| Rodar sem Docker | `PORT=3100 DB_PATH=/tmp/x.db node src/server.js` |
| Seed (idempotente) | `npm run seed` |

Variáveis: `PORT`, `DB_PATH`, `PARTNER_API_KEY` (padrão `catraca-parceiro-dev-key`), `GATEWAY_DELAY_SCALE` (padrão `1`; só testes usam <1 — o modo padrão segue os atrasos do brief).

## Regras do projeto
1. Stack: Node 24 + Express + `node:sqlite`, HTML no servidor. Única dependência de runtime: `express`. Não adicione dependências sem necessidade.
2. O **esquema** do banco é só da F01 (`src/db.js`). Não o altere em outras features.
3. R07 (lotação sob concorrência): compra sempre via `purchaseTicket` (`tx` = `BEGIN IMMEDIATE`). Nunca conte vagas fora de `tx` para decidir uma compra.
4. Status só mudam por UPDATE com guarda (`WHERE status='pending'`, `WHERE checked_in=0`…): respostas tardias e corridas não podem regredir estados (R11).
5. Textos de interface e mensagens são os do brief, exatos (ex.: "Ingressos esgotados", "Entrada liberada").
6. Cada mudança com teste automatizado. Rode `npm test` antes de commitar; `./scripts/gates.sh` antes do PR.
7. **Quem implementa não avalia.** A avaliação de cada feature é de um agente com contexto separado, contra `contrato.md`. Relatórios (`docs/features/Fxx-*/avaliacoes/*.md`) são imutáveis depois de commitados: uma nova avaliação gera um arquivo novo.
8. Atualize `docs/estado.json` quando o status de uma feature mudar (ele precisa bater com a realidade).
9. Sem chaves reais, sem `.env` versionado; o gateway é sempre o simulado.
10. Commits pequenos e frequentes, mensagem em português no imperativo; PRs para `main` (nunca force-push na `main`).

## Mapa dos artefatos
| Artefato | Caminho |
|---|---|
| Brief original | `docs/BRIEF.md` |
| PRD (features, grafo, waves, critérios) | `docs/PRD.md` |
| Spec / plano / contrato por feature | `docs/features/Fxx-*/{spec,plano,contrato}.md` |
| Relatórios de avaliação | `docs/features/Fxx-*/avaliacoes/` |
| Fluxo final do avaliador (main) | `docs/avaliacoes-finais/` |
| Estado do projeto | `docs/estado.json` |
| Código | `src/` (rotas em `src/routes`, serviços em `src/services`, seções da gestão em `src/manage`) · testes em `test/` |
| Harness | `scripts/`, `Dockerfile`, `docker-compose.yml` |

## Ciclo por feature
spec → plano → contrato → implementar (branch/worktree própria) → PR → avaliar (agente separado) → corrigir → reavaliar até o relatório mais recente aprovar tudo → atualizar `docs/estado.json`.
