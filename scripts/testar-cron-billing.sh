#!/usr/bin/env bash
# Testa a rotina de cobrança no servidor local.
# Uso: bash scripts/testar-cron-billing.sh
set -euo pipefail

if [ -f .env.local ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env.local
  set +a
fi

: "${CRON_SECRET:?Defina CRON_SECRET no .env.local}"
URL="${APP_URL:-http://localhost:3000}"

echo "Chamando ${URL%/}/api/cron/billing"

curl -sS -X POST \
  -H "Authorization: Bearer $CRON_SECRET" \
  -H 'Content-Type: application/json' \
  "${URL%/}/api/cron/billing"

echo
