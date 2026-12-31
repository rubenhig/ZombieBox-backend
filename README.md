# ZombieBox - Backend

Cuentas, amigos, salas y resultados de [ZombieBox](https://github.com/rubenhig/ZombieBox), con [Nakama](https://heroiclabs.com/docs/nakama/) y PostgreSQL.

```bash
scripts/setup.sh        # crea .env con secretos al azar y compila
docker compose up -d    # http://localhost:7350; consola en http://localhost:7351 (admin y CONSOLE_PASSWORD)
scripts/test.sh         # lo prueba todo en un backend aparte, y lo borra
```

`.env` no se sube a git. `HTTP_KEY` y `TICKET_SECRET` son las dos claves que necesitan también los servidores de partida.

## En un VPS

Backend y salas juntos, aunque el VPS tenga otros proyectos. Allí solo hacen falta los dos `docker-compose*.yml`, `build/index.js`, un `.env` propio con `PORT`, `PUBLIC_ADDRESS` y `WEB_NETWORK`, y `scripts/update-rooms.sh`, que pone y actualiza los servidores de partidas con cada versión publicada del juego (explica cómo instalarlo):

```bash
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --wait
```

Nakama solo sale a internet por el nginx del VPS, con HTTPS: hacia `http://zombiebox-nakama:7350`, con las cabeceras `Upgrade` y `Connection` para las salas. Las partidas van directas por UDP, puertos 7800 y 7801.

Para mudarlo se copia la base de datos: `docker compose exec -T postgres pg_dump -U nakama nakama`.

## Cómo funciona

```
Juego ── cuenta, amigos, sala ──> Nakama <── "¿hay algo para mí?" cada segundo ── Servidores de partida
  └──────────────── partida, con el pase que le ha dado la sala ───────────────────────┘
```

1. Se entra con correo y contraseña, o con Google: el juego abre el navegador y aquí se comprueba con Google. La clave se guarda copiándola y ejecutando `scripts/google.sh`. Los nombres son únicos sin distinguir mayúsculas.
2. Alguien crea una **sala** y pasa su código de cinco letras. Quien la lleva elige modo, mapa y límites.
3. Al empezar, la sala reserva un **servidor de partida** libre con la misma versión del juego.
4. Cuando está listo, cada jugador recibe la dirección y un **pase firmado** con su usuario, su equipo y sus logros. El servidor comprueba la firma, así que nadie entra sin sala ni con el nombre de otro.
5. Al acabar, el servidor envía los **resultados** y la sala vuelve a esperar con la misma gente.

Las estadísticas y los logros solo los escribe el servidor de partida. Lo que el juego no usa de Nakama está cerrado en `src/main.ts`.

| Archivo | Qué hace |
|---|---|
| `src/rules.ts` | Modos, mapas y límites. Tienen que coincidir con los del juego |
| `src/accounts.ts` | Reglas del registro |
| `src/room.ts` | La sala: mensajes, chat, invitaciones y arranque |
| `src/servers.ts` | Reserva de servidores de partida |
| `src/tickets.ts` | Pases firmados |
| `src/results.ts` | Estadísticas, logros y clasificaciones |

## Lo que falta

- El correo no se verifica y no se puede recuperar la contraseña: hace falta un servicio de envío.
- Emparejar con desconocidos (#5).

**Al programar**, los objetos del estado de una sala se envuelven de nuevo en cada lectura: compara siempre por identificador, nunca con `===`.
