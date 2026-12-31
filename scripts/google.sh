#!/usr/bin/env bash
# Espera a que copies la clave de Google, la guarda y reinicia Nakama. No la enseña.
# Uso: scripts/google.sh        en este ordenador
#      scripts/google.sh vps    en /opt/zombiebox del servidor con ese nombre de SSH
set -euo pipefail
cd "$(dirname "$0")/.."
client="$(sed -n 's/^ *GOOGLE_CLIENT_ID: //p' docker-compose.yml)"
# Con un código inventado, Google se queja de la clave si no es la de este cliente, y si lo es, del código.
valid() {
  local answer
  answer="$(printf '%s' "$1" | curl -sS -m 15 https://oauth2.googleapis.com/token -d grant_type=authorization_code \
    --data-urlencode "code=4/0AfakeFAKEfakeFAKEfakeFAKEfakeFAKEfakeFAKEfakeFAKEfakeFAKEfakeFAKEfakeFA" \
    -d redirect_uri=http://127.0.0.1:50000 -d "client_id=$client" --data-urlencode client_secret@-)"
  case "$answer" in *invalid_grant*) return 0 ;; *) return 1 ;; esac
}
echo "Copia ahora la clave de Google (empieza por GOCSPX-). Espero minuto y medio."
secret=""; tried=""
for _ in $(seq 1 90); do
  copied="$(pbpaste | tr -d '[:space:]')"
  case "$copied" in GOCSPX-*)
    if [ "$copied" != "$tried" ]; then
      if valid "$copied"; then secret="$copied"; break; fi
      tried="$copied"; echo "Google dice que la clave copiada no es la del cliente Zombie Box. Sigo esperando otra."
    fi ;;
  esac
  sleep 1
done
[ -n "$secret" ] || { echo "No he recibido una clave que valga, y no he cambiado nada. Vuelve a ejecutarlo."; exit 1; }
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
