# Plano — F01

1. `package.json`, `.gitignore`, `.dockerignore`, `src/config.js`, `src/db.js` (esquema + `tx`), `src/lib/*`.
2. `src/auth.js`, `src/routes/auth.js`, `src/routes/index.js`, `src/app.js`, `src/background.js`, `src/server.js`, `/healthz`.
3. `src/seed.js` (idempotente) e chamada no boot.
4. `test/helpers.js` + testes: libs, seats (R05), auth/signup/login, requireRole, seed idempotente.
5. `Dockerfile`, `docker-compose.yml`, `scripts/up.sh|down.sh|gates.sh`.
6. `AGENTS.md`, `CLAUDE.md`, `README.md` (como rodar, endereços, credenciais, mapa).
7. Rodar gates; subir/derrubar/subir de novo; commit.
