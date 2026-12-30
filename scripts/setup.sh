#!/usr/bin/env bash
# Crea .env con secretos al azar (si no existe) y compila. Después: docker compose up -d
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  umask 077
  for name in POSTGRES_PASSWORD SESSION_KEY REFRESH_KEY HTTP_KEY CONSOLE_PASSWORD CONSOLE_KEY TICKET_SECRET; do
    echo "$name=$(openssl rand -hex 24)"
  done > .env
  # Va dentro del juego, así que no es un secreto.
  echo "SERVER_KEY=zombiebox" >> .env
fi
[ -d node_modules ] || npm ci
npm run --silent build
