// Una sala: gente que se junta, configura la partida y vuelve aquí cuando acaba.

const ROOM = "room";
const TICKS = 4;
const EMPTY_SECONDS = 20;
/** Lo que se espera a que un servidor reservado diga que está listo. */
const READY_SECONDS = 45;
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Del cliente a la sala.
const OP_SETTINGS = 1, OP_TEAM = 2, OP_CHAT = 3, OP_START = 4, OP_INVITE = 5, OP_KICK = 6;
// De la sala al cliente.
const OP_STATE = 10, OP_CHATTED = 11, OP_GO = 12, OP_NOTICE = 13, OP_KICKED = 14;
const INVITE_CODE = 100;

interface Member {
  presence: nkruntime.Presence;
  team: number;
  /** Mensajes que puede mandar todavía; se recupera uno por segundo. */
  credit: number;
}

interface RoomState {
  id: string;
  code: string;
  version: string;
  settings: Settings;
  /** Por orden de llegada: el primero la lleva. */
  members: Member[];
  /** Quien ha sido expulsado no vuelve. */
  banned: string[];
  phase: "lobby" | "starting" | "playing";
  match: string;
  server: string;
  since: number;
  empty: number;
  games: number;
}

const matchInit: nkruntime.MatchInitFunction<RoomState> = function (ctx, _logger, _nk, params) {
  const state: RoomState = {
    id: ctx.matchId as string, code: params.code, version: params.version, settings: changeSettings(defaultSettings(), params.settings || {}),
    members: [], banned: [], phase: "lobby", match: "", server: "", since: 0, empty: 0, games: 0,
  };
  return { state: state, tickRate: TICKS, label: roomLabel(state) };
};

function roomLabel(s: RoomState): string {
  return JSON.stringify({
    code: s.code, open: s.settings.isPublic ? 1 : 0, version: s.version, mode: s.settings.mode, map: s.settings.map,
    players: s.members.length, max: MODES[s.settings.mode].maxPlayers, phase: s.phase, host: s.members.length ? s.members[0].presence.username : "",
  });
}

const matchJoinAttempt: nkruntime.MatchJoinAttemptFunction<RoomState> = function (_ctx, _logger, _nk, _dispatcher, _tick, s, presence, metadata) {
  let reason = "";
  if ((metadata.code || "") !== s.code) reason = "Ese código no es de esta sala.";
  else if (metadata.version !== s.version) reason = "La sala usa la versión " + s.version + " del juego.";
  else if (s.banned.indexOf(presence.userId) >= 0) reason = "Te han echado de esta sala.";
  else if (s.members.length >= MODES[s.settings.mode].maxPlayers && !s.members.some(function (m) { return m.presence.userId === presence.userId; })) reason = "La sala está llena.";
  return { state: s, accept: reason === "", rejectMessage: reason };
};

const matchJoin: nkruntime.MatchJoinFunction<RoomState> = function (ctx, _logger, nk, dispatcher, _tick, s, presences) {
  presences.forEach(function (p) {
    const old = s.members.filter(function (m) { return m.presence.userId === p.userId; })[0];
    // La misma cuenta desde otro sitio: se queda el último.
    if (old) {
      dispatcher.matchKick([old.presence]);
      old.presence = p;
    } else s.members.push({ presence: p, team: 0, credit: 5 });
    if (s.phase === "playing") sendTickets(ctx, nk, dispatcher, s, [p]);
  });
  publish(dispatcher, s);
  return { state: s };
};

const matchLeave: nkruntime.MatchLeaveFunction<RoomState> = function (_ctx, _logger, _nk, dispatcher, _tick, s, presences) {
  presences.forEach(function (p) {
    s.members = s.members.filter(function (m) { return m.presence.sessionId !== p.sessionId; });
  });
  publish(dispatcher, s);
  return { state: s };
};

const matchLoop: nkruntime.MatchLoopFunction<RoomState> = function (ctx, logger, nk, dispatcher, tick, s, messages) {
  if (tick % TICKS === 0) s.members.forEach(function (m) { m.credit = Math.min(5, m.credit + 1); });
  messages.forEach(function (message) {
    const member = s.members.filter(function (m) { return m.presence.sessionId === message.sender.sessionId; })[0];
    if (!member) return;
    let data: any = {};
    try {
      data = JSON.parse(nk.binaryToString(message.data)) || {};
    } catch (_) { /* vacío o mal escrito */ }
    receive(ctx, logger, nk, dispatcher, s, member, message.opCode, data);
  });

  // El servidor puede haberse caído a mitad.
  if (s.phase !== "lobby" && tick % (TICKS * 5) === 0) {
    const alive = busyServer(nk, s.server, s.match);
    if (!alive || s.phase === "starting" && now() - s.since > READY_SECONDS) {
      s.phase = "lobby";
      notice(dispatcher, "Se ha perdido el servidor de la partida.", null);
      publish(dispatcher, s);
    }
  }
  s.empty = s.members.length ? 0 : s.empty + 1;
  return s.empty > EMPTY_SECONDS * TICKS ? null : { state: s };
};

function receive(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, s: RoomState, from: Member, op: number, data: any): void {
  // Por usuario y no con ===: Nakama envuelve de nuevo los objetos del estado cada vez que se leen.
  const leads = s.members[0].presence.userId === from.presence.userId;
  if (op === OP_SETTINGS && leads && s.phase === "lobby") {
    const next = changeSettings(s.settings, data);
    if (s.members.length > MODES[next.mode].maxPlayers) return notice(dispatcher, "Sois demasiados para ese modo.", [from.presence]);
    s.settings = next;
    publish(dispatcher, s);
  } else if (op === OP_TEAM && s.phase === "lobby") {
    from.team = clampInt(data.team, 0, 2, 0);
    publish(dispatcher, s);
  } else if (op === OP_CHAT) {
    const text = String(data.text || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
    if (!text || from.credit <= 0) return;
    from.credit--;
    dispatcher.broadcastMessage(OP_CHATTED, JSON.stringify({ from: from.presence.username, text: text }));
  } else if (op === OP_INVITE && from.credit > 0) {
    from.credit--;
    // Solo a amigos (estado 0), para que nadie pueda molestar a desconocidos.
    const wanted = String(data.user || "");
    const friends = nk.friendsList(from.presence.userId, 1000, 0).friends || [];
    if (!friends.some(function (f) { return !!f.user && f.user.userId === wanted; })) return;
    nk.notificationSend(wanted, "invite", { code: s.code, from: from.presence.username, mode: s.settings.mode }, INVITE_CODE, from.presence.userId, false);
  } else if (op === OP_KICK && leads && data.user !== from.presence.userId) {
    const target = s.members.filter(function (m) { return m.presence.userId === data.user; })[0];
    if (!target) return;
    s.banned.push(target.presence.userId);
    dispatcher.broadcastMessage(OP_KICKED, JSON.stringify({ text: "Te han echado de la sala." }), [target.presence]);
    dispatcher.matchKick([target.presence]);
  } else if (op === OP_START && leads && s.phase === "lobby") start(logger, nk, dispatcher, s, from);
}

function start(logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, s: RoomState, leader: Member): void {
  const rules = MODES[s.settings.mode];
  const total = Math.max(s.members.length, s.settings.bots);
  if (total < 2 && s.settings.mode !== "zombies") return notice(dispatcher, "Hacen falta dos jugadores, o añade bots.", [leader.presence]);
  const match = s.code + "-" + (++s.games) + "-" + now();
  const map = s.settings.map || rules.maps[Math.floor(Math.random() * rules.maps.length)];
  const server = claimServer(nk, s.version, { room: s.id, match: match, settings: s.settings, map: map, players: s.members.map(function (m) { return m.presence.userId; }) });
  if (!server) return notice(dispatcher, "Ahora mismo no hay servidores libres. Prueba en un momento.", null);
  logger.info("Partida %s en %s", match, server);
  s.phase = "starting";
  s.match = match;
  s.server = server;
  s.since = now();
  publish(dispatcher, s);
}

/** A cada uno, dónde se juega y su pase. */
function sendTickets(ctx: nkruntime.Context, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, s: RoomState, to: nkruntime.Presence[]): void {
  const server = busyServer(nk, s.server, s.match);
  if (!server || !server.job) return;
  // Quien llega tarde también tiene que contar en los resultados.
  const late = to.filter(function (p) { return server.job!.players.indexOf(p.userId) < 0; });
  if (late.length) addPlayers(nk, s.server, s.match, late.map(function (p) { return p.userId; }));
  const profiles = readProfiles(nk, to.map(function (p) { return p.userId; }));
  to.forEach(function (p) {
    const member = s.members.filter(function (m) { return m.presence.userId === p.userId; })[0];
    const ticket = signTicket(ctx, nk, {
      user: p.userId, name: p.username, room: s.match, team: member && MODES[s.settings.mode].teams ? member.team : 0,
      achievements: Object.keys(profiles[p.userId].achievements), expires: now() + TICKET_SECONDS,
    });
    dispatcher.broadcastMessage(OP_GO, JSON.stringify({ address: server.address, port: server.port, ticket: ticket, match: s.match }), [p]);
  });
}

/** El servidor escribe a la vez que está vivo, así que puede hacer falta repetir. */
function addPlayers(nk: nkruntime.Nakama, id: string, match: string, users: string[]): void {
  for (let i = 0; i < 5; i++) {
    const found = readServer(nk, id);
    const server = found && (found.value as GameServer);
    if (!found || !server || !server.job || server.job.match !== match) return;
    server.job.players = server.job.players.concat(users);
    if (writeServer(nk, id, server, found.version)) return;
  }
}

const matchSignal: nkruntime.MatchSignalFunction<RoomState> = function (ctx, _logger, nk, dispatcher, _tick, s, data) {
  const signal = JSON.parse(data);
  if (signal.match !== s.match) return { state: s, data: "" };
  if (signal.type === "ready" && s.phase === "starting") {
    s.phase = "playing";
    sendTickets(ctx, nk, dispatcher, s, s.members.map(function (m) { return m.presence; }));
  } else if (signal.type === "over") s.phase = "lobby";
  publish(dispatcher, s);
  return { state: s, data: "" };
};

const matchTerminate: nkruntime.MatchTerminateFunction<RoomState> = function (_ctx, _logger, _nk, dispatcher, _tick, s) {
  notice(dispatcher, "El servidor se está reiniciando.", null);
  return { state: s };
};

function notice(dispatcher: nkruntime.MatchDispatcher, text: string, to: nkruntime.Presence[] | null): void {
  dispatcher.broadcastMessage(OP_NOTICE, JSON.stringify({ text: text }), to);
}

function publish(dispatcher: nkruntime.MatchDispatcher, s: RoomState): void {
  dispatcher.matchLabelUpdate(roomLabel(s));
  if (s.members.length === 0) return;
  dispatcher.broadcastMessage(OP_STATE, JSON.stringify({
    code: s.code, phase: s.phase, settings: s.settings, leader: s.members[0].presence.userId,
    members: s.members.map(function (m) { return { user: m.presence.userId, name: m.presence.username, team: m.team }; }),
  }));
}

// --- Entrar ---

function playersOnly(ctx: nkruntime.Context): void {
  if (!ctx.userId) fail("Hay que entrar con una cuenta.", nkruntime.Codes.UNAUTHENTICATED);
}

/** {version, settings} -> {id, code} */
function rpcRoomCreate(ctx: nkruntime.Context, _logger: nkruntime.Logger, nk: nkruntime.Nakama, payload: string): string {
  playersOnly(ctx);
  const ask = JSON.parse(payload || "{}");
  if (typeof ask.version !== "string" || !/^[\w.\-]{1,20}$/.test(ask.version)) fail("Falta la versión del juego.", nkruntime.Codes.INVALID_ARGUMENT);
  let code = "";
  do {
    code = "";
    for (let i = 0; i < 5; i++) code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  } while (findRoom(nk, code));
  return JSON.stringify({ id: nk.matchCreate(ROOM, { code: code, version: ask.version, settings: ask.settings }), code: code });
}

function findRoom(nk: nkruntime.Nakama, code: string): nkruntime.Match | null {
  return nk.matchList(1, true, null, 0, 100, "+label.code:" + code)[0] || null;
}

/** {code} -> {id, code} */
function rpcRoomFind(ctx: nkruntime.Context, _logger: nkruntime.Logger, nk: nkruntime.Nakama, payload: string): string {
  playersOnly(ctx);
  const code = String(JSON.parse(payload || "{}").code || "").trim().toUpperCase();
  const room = /^[A-Z0-9]{5}$/.test(code) ? findRoom(nk, code) : null;
  if (!room) return fail("No hay ninguna sala con ese código.", nkruntime.Codes.NOT_FOUND);
  return JSON.stringify({ id: room.matchId, code: code });
}

/** {version} -> {rooms: [...]}: las públicas en las que se cabe. */
function rpcRoomList(ctx: nkruntime.Context, _logger: nkruntime.Logger, nk: nkruntime.Nakama, payload: string): string {
  playersOnly(ctx);
  const version = JSON.parse(payload || "{}").version;
  const rooms = nk.matchList(50, true, null, 1, 100, "+label.open:1")
    .map(function (m) { return JSON.parse(m.label); })
    .filter(function (r) { return r.version === version && r.players < r.max; });
  return JSON.stringify({ rooms: rooms });
}
