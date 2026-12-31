#!/usr/bin/env bash
# Pone en el VPS el servidor de partidas de la última versión publicada de ZombieBox, si no es la que
# hay y nadie está jugando. Lo ejecuta cron cada diez minutos; no necesita ninguna clave.
# Instalar: copiarlo a /opt/zombiebox y crear /etc/cron.d/zombiebox con
#   */10 * * * * root /opt/zombiebox/update-rooms.sh >> /var/log/zombiebox-update.log 2>&1
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
repo="${REPO:-rubenhig/ZombieBox}"
cd "${DIR:-/opt/zombiebox}"
exec 9>.update.lock; flock -n 9 || exit 0
say() { echo "$(date -Is) $*"; }
compose() { docker compose -f docker-compose.yml -f docker-compose.vps.yml "$@"; }

release="$(curl -fsS -m 20 "https://api.github.com/repos/$repo/releases/latest" 2>/dev/null)" || exit 0 # aún no hay ninguna, o no hay red
read -r version url digest < <(python3 -c '
import json, re, sys
r = json.load(sys.stdin)
v = r["tag_name"].removeprefix("v")
a = next((a for a in r["assets"] if a["name"] == "zombiebox-server.tar.gz"), None)
if a and re.fullmatch(r"\d+\.\d+\.\d+", v): print(v, a["browser_download_url"], a["digest"].removeprefix("sha256:"))
' <<< "$release") || exit 0
current="$(docker inspect -f '{{.Config.Image}}' "$(compose ps -q rooms)" 2>/dev/null || true)"
[ "$current" != "zombiebox-server:$version" ] || exit 0

if ! docker image inspect "zombiebox-server:$version" >/dev/null 2>&1; then
  say "descargo la $version"
  file="$(mktemp)"; trap 'rm -f "$file"' EXIT
  curl -fsSL -m 900 -o "$file" "$url"
  echo "$digest  $file" | sha256sum -c --quiet
  nice -n 19 docker load -q -i "$file"
fi

# Cada servidor escribe "waiting" al arrancar y "match" al recibir una partida; después vuelve a arrancar.
logs="$(compose logs --no-log-prefix rooms 2>&1 || true)"
servers="$(grep -oE '^GameHost: [^ ]+ waiting' <<< "$logs" | sort -u | wc -l || true)"
playing=$(( $(grep -c '^GameHost: match ' <<< "$logs" || true) + servers - $(grep -cE '^GameHost: [^ ]+ waiting' <<< "$logs" || true) ))
if [ "$playing" -gt 0 ] && [ -z "${FORCE:-}" ]; then say "la $version espera: hay $playing partida(s)"; exit 0; fi

sed -i '/^ROOMS_VERSION=/d' .env
echo "ROOMS_VERSION=$version" >> .env
# Solo los servidores: .env ha cambiado y, sin --no-deps, se reiniciaría Nakama y echaría a la gente de las salas.
compose up -d --no-deps rooms 2>&1 | tail -1
say "servidores en la $version"
# Se queda la anterior, por si hay que volver.
docker images --format '{{.Repository}}:{{.Tag}}' zombiebox-server | tail -n +3 | xargs -r docker rmi >/dev/null 2>&1 || true
