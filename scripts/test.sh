#!/usr/bin/env bash
# Levanta un backend aparte, con su propia base de datos, lo prueba y lo borra.
set -euo pipefail
cd "$(dirname "$0")/.."
./scripts/setup.sh
export PORT="${PORT:-17350}" CONSOLE_PORT="${CONSOLE_PORT:-17351}"
export COMPOSE_PROJECT_NAME="zombiebox-test-$PORT"
trap 'docker compose down -v --timeout 2 >/dev/null 2>&1' EXIT
docker compose up -d --wait --quiet-pull 2>&1 | tail -3 || { docker compose logs nakama | tail -30; exit 1; }
HTTP_KEY="$(sed -n 's/^HTTP_KEY=//p' .env)" TICKET_SECRET="$(sed -n 's/^TICKET_SECRET=//p' .env)" npm test || { docker compose logs nakama | tail -30; exit 1; }
