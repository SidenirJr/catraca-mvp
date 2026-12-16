#!/usr/bin/env bash
# Derruba tudo que up.sh iniciou. Com -v, apaga também os dados (volume).
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose down --remove-orphans "$@"
