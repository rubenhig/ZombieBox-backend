#!/usr/bin/env bash
# Guarda la clave de Google que está copiada en el portapapeles y reinicia Nakama. No la enseña.
# Uso: scripts/google.sh        en este ordenador
#      scripts/google.sh vps    en /opt/zombiebox del servidor con ese nombre de SSH
set -euo pipefail
cd "$(dirname "$0")/.."
secret="$(pbpaste | tr -d '[:space:]')"
case "$secret" in
  GOCSPX-*) ;;
  *) echo "Lo copiado no es una clave de Google: empiezan por GOCSPX-"; exit 1 ;;
esac
# La clave va por la entrada, nunca como argumento: los argumentos los ve cualquier proceso.
save='set -euo pipefail; umask 077; IFS= read -r secret
others="$(grep -v "^GOOGLE_CLIENT_SECRET=" .env)"
printf "%s\nGOOGLE_CLIENT_SECRET=%s\n" "$others" "$secret" > .env'
if [ -n "${1:-}" ]; then
  printf '%s\n' "$secret" | ssh "$1" "cd /opt/zombiebox && bash -c '$save' && docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --no-deps --wait nakama 2>&1 | tail -1"
else
  printf '%s\n' "$secret" | bash -c "$save"
  docker compose up -d --wait 2>&1 | tail -1
fi
echo "Guardada. Ya se puede entrar con Google."
