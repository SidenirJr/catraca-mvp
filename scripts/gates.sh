#!/usr/bin/env bash
# Gates do projeto: checagem de sintaxe + testes automatizados, dentro de container (mesmo ambiente em qualquer máquina).
set -euo pipefail
cd "$(dirname "$0")/.."
docker build -q -t catraca-gates . >/dev/null
docker run --rm catraca-gates sh -c 'find src -name "*.js" -print0 | xargs -0 -n1 node --check && npm test'
