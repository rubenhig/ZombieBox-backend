// Servidores de partida. Están arrancados de antemano y preguntan cada segundo si hay algo para ellos;
// así nadie necesita permiso para crear procesos. Cada uno juega una partida y vuelve a empezar de cero.

const SERVERS = "servers";
const SERVER_LOST_SECONDS = 15;

interface GameServer {
  address: string;
  port: number;
  version: string;
  seen: number;
  /** La partida que tiene, o null si está libre. */
  job: Job | null;
}

interface Job {
  room: string;
  /** Distingue dos partidas seguidas de la misma sala. */
  match: string;
  settings: Settings;
  map: string;
  players: string[];
}

function now(): number {
  return Math.floor(Date.now() / 1000);
}

/** Solo con la clave de servidor: un jugador siempre trae su usuario. */
function serversOnly(ctx: nkruntime.Context): void {
  if (ctx.userId) fail("No permitido.", nkruntime.Codes.PERMISSION_DENIED);
}

function readServer(nk: nkruntime.Nakama, id: string): nkruntime.StorageObject | null {
  return nk.storageRead([{ collection: SERVERS, key: id, userId: SYSTEM_USER }])[0] || null;
}

/** Falla si alguien lo ha cambiado desde que se leyó: así dos salas no se quedan con el mismo. */
function writeServer(nk: nkruntime.Nakama, id: string, value: GameServer, version: string): boolean {
  try {
    nk.storageWrite([{ collection: SERVERS, key: id, userId: SYSTEM_USER, value: value, version: version, permissionRead: 0, permissionWrite: 0 }]);
    return true;
  } catch (_) {
    return false;
  }
}

/** {id, address, port, version, fresh} -> {job}. "fresh" es la primera vez: si tenía una partida, se ha perdido. */
function rpcServerPoll(ctx: nkruntime.Context, _logger: nkruntime.Logger, nk: nkruntime.Nakama, payload: string): string {
  serversOnly(ctx);
  const ask = JSON.parse(payload);
  const old = readServer(nk, ask.id);
  const job = old && !ask.fresh ? (old.value as GameServer).job : null;
  writeServer(nk, ask.id, { address: ask.address, port: ask.port, version: ask.version, seen: now(), job: job }, old ? old.version : "*");
  return JSON.stringify({ job: job });
}

/** Reserva un servidor libre con la misma versión del juego. */
function claimServer(nk: nkruntime.Nakama, version: string, job: Job): string | null {
  let cursor: string | undefined = undefined;
  do {
    const page: nkruntime.StorageObjectList = nk.storageList(SYSTEM_USER, SERVERS, 100, cursor);
    const objects = page.objects || [];
    for (let i = 0; i < objects.length; i++) {
      const server = objects[i].value as GameServer;
      if (server.job || server.version !== version || now() - server.seen > SERVER_LOST_SECONDS) continue;
      server.job = job;
      if (writeServer(nk, objects[i].key, server, objects[i].version)) return objects[i].key;
    }
    cursor = page.cursor;
  } while (cursor);
  return null;
}

/** El servidor, si sigue vivo y con esa partida. */
function busyServer(nk: nkruntime.Nakama, id: string, match: string): GameServer | null {
  const found = readServer(nk, id);
  if (!found) return null;
  const server = found.value as GameServer;
  return server.job && server.job.match === match && now() - server.seen <= SERVER_LOST_SECONDS ? server : null;
}

/** {id, match}: ya se puede entrar. */
function rpcServerReady(ctx: nkruntime.Context, _logger: nkruntime.Logger, nk: nkruntime.Nakama, payload: string): string {
  serversOnly(ctx);
  const data = JSON.parse(payload);
  const server = busyServer(nk, data.id, data.match);
  if (!server || !server.job) return fail("Esa partida no es de este servidor.", nkruntime.Codes.FAILED_PRECONDITION);
  nk.matchSignal(server.job.room, JSON.stringify({ type: "ready", match: data.match }));
  return "{}";
}

/** {id, match, players: [...]}: se ha terminado. Guarda los resultados y deja el servidor libre. */
function rpcServerResult(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, payload: string): string {
  serversOnly(ctx);
  const data = JSON.parse(payload);
  const found = readServer(nk, data.id);
  const server = found && (found.value as GameServer);
  // Primero se libera: si el envío se repite, la segunda vez ya no cuenta.
  if (!found || !server || !server.job || server.job.match !== data.match) return fail("Esa partida no es de este servidor.", nkruntime.Codes.FAILED_PRECONDITION);
  const job = server.job;
  server.job = null;
  server.seen = 0; // va a apagarse: no hay que contar con él hasta que vuelva a preguntar
  if (!writeServer(nk, data.id, server, found.version)) return fail("Repite el envío.", nkruntime.Codes.ABORTED);
  saveResults(logger, nk, job, data.players || []);
  try {
    nk.matchSignal(job.room, JSON.stringify({ type: "over", match: data.match }));
  } catch (_) {
    logger.info("La sala %s ya no existe", job.room);
  }
  return "{}";
}
