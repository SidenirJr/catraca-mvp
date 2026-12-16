#!/usr/bin/env bash
# Sobe o produto (build + seed no boot) e espera ficar saudável.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose up -d --build --wait
PORT="${WEB_PORT:-3000}"
cat <<MSG

Catraca no ar:  WEB=API=http://localhost:${PORT}
Organizador A:  organizador.a@catraca.test / Organizador-A-123
Organizador B:  organizador.b@catraca.test / Organizador-B-123
Participante:   participante@catraca.test  / Participante-123
Chave parceiro: ${PARTNER_API_KEY:-catraca-parceiro-dev-key}  (cabeçalho X-Api-Key)
MSG
