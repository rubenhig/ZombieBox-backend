#!/usr/bin/env bash
# Guarda en .env la clave de Google que está copiada en el portapapeles y reinicia el backend. No la enseña.
set -euo pipefail
cd "$(dirname "$0")/.."
secret="$(pbpaste | tr -d '[:space:]')"
case "$secret" in
  GOCSPX-*) ;;
  *) echo "Lo copiado no es una clave de Google: empiezan por GOCSPX-"; exit 1 ;;
esac
umask 077
others="$(grep -v '^GOOGLE_CLIENT_SECRET=' .env)"
printf '%s\nGOOGLE_CLIENT_SECRET=%s\n' "$others" "$secret" > .env
docker compose up -d --wait 2>&1 | tail -1
echo "Guardada. Ya se puede entrar con Google."
