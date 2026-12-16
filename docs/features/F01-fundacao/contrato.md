# Contrato — F01 Fundação, contas e harness

## Pré-requisitos de ambiente
Linux/macOS com Docker, Git e Node ≥22. Clone limpo do repositório em pasta vazia (`$R`). Porta 3000 livre. Credenciais no README.

## Itens
| Item | Como verificar | Esperado |
|---|---|---|
| **C01** | `cd $R && ./scripts/up.sh`; `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/healthz` e `…/login` (a vitrine `/` pertence à F02) | `up.sh` termina com exit 0 sem passo extra; HTTP 200 nos dois |
| **C02** | Para cada credencial da seed: `curl -si -c jar -d 'email=…&password=…' http://localhost:3000/login` | 302 com `Set-Cookie: sid=`; `GET /login` com o jar mostra "Sair" |
| **C03** | `./scripts/down.sh`; `curl -s -o /dev/null -w '%{http_code}' --max-time 3 localhost:3000/`; `docker ps --format '{{.Names}}'`; depois `./scripts/up.sh` e repetir C02 | após down: curl falha (000) e nenhum container do projeto; segundo `up.sh` exit 0; logins da seed funcionam |
| **C04** | `./scripts/gates.sh; echo $?` | exit 0; saída lista testes executados (`# pass N`, `# fail 0`) |
| **C05** | `docker compose config \| grep -iE 'stripe\|api_key\|secret'`; subir sem exportar nenhuma variável | nenhuma chave de pagamento exigida; produto sobe e `/healthz` = `ok` |
| **C06** | `grep -E 'up.sh\|down.sh\|gates.sh' AGENTS.md`; `grep -i 'AGENTS.md' CLAUDE.md` | AGENTS.md traz os 3 comandos, regras e mapa dos artefatos; CLAUDE.md aponta para ele |
| **C07** | Signup via curl: (a) válido; (b) mesmo e-mail; (c) e-mail `abc`; (d) senha `123`; depois login/logout (`POST /logout`) | (a) 302 e sessão; (b),(c),(d) 4xx com mensagem e nenhum usuário criado; após logout `GET /login` mostra "Entrar" |
| **C08** | `POST /signup` com `role=organizer`; entrar e `GET /organizer`; contar usuários `organizer` (`docker compose exec app node -e …` ou DB de teste) | usuário criado é participante; `/organizer` = 403; seed tem exatamente 2 organizadores e 1 participante |
| **C09** | `node --test test/seats.test.js` (ou gates) cobre: pendente+confirmado ocupam; declined/cancelled/refunded não; cancelado → 0 | todos passam |
| **C10** | `GET /organizer` anônimo; como participante; como organizador A | 302 `/login?next=/organizer`; 403; 200 |
| **C11** | Rodar `node src/seed.js` duas vezes seguidas sobre o mesmo `DB_PATH` | exit 0 nas duas; continua 3 usuários |

## Mapeamento critério → itens
| Critério | Itens |
|---|---|
| F01-A1 | C01, C02 |
| F01-A2 | C03, C11 |
| F01-A3 | C04 |
| F01-A4 | C05 |
| F01-A5 | C06 |
| F01-A6 | C07 |
| F01-A7 | C08, C11 |
| F01-A8 | C09 |
| F01-A9 | C10 |
| X-01 (parte F01) | C10 (papel organizador acessa área protegida), C02 |
| X-02 (parte F01) | C07 (conta de participante criada), C09 |
