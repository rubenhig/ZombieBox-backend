// Lo que haría el juego y lo que haría un servidor de partida, contra un Nakama de verdad.
const { describe, test } = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { Client } = require("@heroiclabs/nakama-js");

const { PORT = "17350", HTTP_KEY, TICKET_SECRET } = process.env;
const HOST = "127.0.0.1", run = Date.now().toString(36).slice(-6);
/** Para lo que no se puede provocar desde fuera. Solo toca la base de datos de las pruebas. */
const sql = (text) => execFileSync("docker", ["compose", "exec", "-T", "postgres", "psql", "-qU", "nakama", "-d", "nakama", "-c", text]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reasonOf = async (promise) => {
  try { await promise; } catch (e) { return typeof e.json === "function" ? (await e.json()).message : e.message ?? String(e); }
  assert.fail("tendría que haber fallado");
};

/** Llamada con la clave de los servidores. */
async function asServer(id, body) {
  const r = await fetch(`http://${HOST}:${PORT}/v2/rpc/${id}?http_key=${HTTP_KEY}&unwrap`, { method: "POST", body: JSON.stringify(body) });
  const text = await r.text();
  return { ok: r.ok, ...JSON.parse(text || "{}") };
}

class Player {
  static async join(name) {
    const p = new Player();
    p.client = new Client("zombiebox", HOST, PORT, false);
    p.session = await p.client.authenticateEmail(`${name}-${run}@example.com`, "contraseña1", true, `${name}_${run}`);
    p.id = p.session.user_id;
    p.name = p.session.username;
    p.inbox = [];
    p.socket = p.client.createSocket(false, false);
    p.socket.onmatchdata = (m) => p.inbox.push([m.op_code, JSON.parse(new TextDecoder().decode(m.data))]);
    p.socket.onnotification = (n) => p.inbox.push([n.code, n.content]);
    await p.socket.connect(p.session, true);
    return p;
  }
  async rpc(id, body) { return (await this.client.rpc(this.session, id, body)).payload; }
  async create(settings, version = "1") {
    const { id, code } = await this.rpc("room_create", { version, settings });
    await this.enter(id, code, version);
    return { id, code };
  }
  async enter(id, code, version = "1") { this.room = id; await this.socket.joinMatch(id, undefined, { code, version }); }
  send(op, data = {}) { return this.socket.sendMatchState(this.room, op, JSON.stringify(data)); }
  /** Espera un mensaje y lo saca de la bandeja. */
  async got(op, match = () => true, seconds = 6) {
    for (let i = 0; i < seconds * 20; i++) {
      const at = this.inbox.findIndex(([o, d]) => o === op && match(d));
      if (at >= 0) return this.inbox.splice(at, 1)[0][1];
      await sleep(50);
    }
    assert.fail(`${this.name} no recibe ${op}: ${JSON.stringify(this.inbox)}`);
  }
  leave() { this.socket.disconnect(false); }
}
const OP = { SETTINGS: 1, TEAM: 2, CHAT: 3, START: 4, INVITE: 5, KICK: 6, STATE: 10, CHATTED: 11, GO: 12, NOTICE: 13, INVITED: 100 };

// No comparten nada, así que van a la vez.
describe("backend", { concurrency: true }, () => {
test("cuentas", async () => {
  const client = new Client("zombiebox", HOST, PORT, false);
  const email = `cuenta-${run}@example.com`;
  await client.authenticateEmail(email, "contraseña1", true, `Cuenta_${run}`);
  assert.strictEqual((await client.authenticateEmail(email, "contraseña1", false)).username, `Cuenta_${run}`);
  await reasonOf(client.authenticateEmail(email, "otra-cosa-1", false));
  assert.match(await reasonOf(client.authenticateEmail(`b-${run}@example.com`, "contraseña1", true, `cuenta_${run}`)), /cogido/);
  assert.match(await reasonOf(client.authenticateEmail(`c-${run}@example.com`, "contraseña1", true, "a b")), /3 a 16/);
  assert.match(await reasonOf(client.authenticateDevice(`dispositivo-${run}`, true)), /No permitido/);
});

test("entrar con Google", async () => {
  const client = new Client("zombiebox", HOST, PORT, false);
  const vars = { verifier: "x".repeat(43), redirect: "http://127.0.0.1:5000" };
  // Sin clave lo dice; con ella, Google rechaza un código inventado. En ningún caso se entra.
  assert.match(await reasonOf(client.authenticateGoogle("inventado", true, "", vars)), /no está activado|no ha confirmado/);

  const [p, other] = [await Player.join("google"), await Player.join("ocupado")];
  assert.match(await reasonOf(p.rpc("account_name", { name: `Nuevo_${run}` })), /ya está elegido/);
  sql(`UPDATE users SET google_id = 'g-${run}' WHERE id = '${p.id}'`);
  assert.match(await reasonOf(p.rpc("account_name", { name: other.name.toUpperCase() })), /cogido/);
  assert.match(await reasonOf(p.rpc("account_name", { name: "a b" })), /3 a 16/);
  await p.rpc("account_name", { name: `Nuevo_${run}` });
  assert.match(await reasonOf(p.rpc("account_name", { name: `Otro_${run}` })), /ya está elegido/);
  // Al renovar la sesión, el nombre ya es el nuevo.
  assert.strictEqual((await p.client.sessionRefresh(p.session)).username, `Nuevo_${run}`);
  p.leave(); other.leave();
});

test("un jugador no puede hacerse pasar por servidor ni tocar sus estadísticas", async () => {
  const p = await Player.join("pillo");
  for (const id of ["server_poll", "server_ready", "server_result"]) assert.match(await reasonOf(p.rpc(id, {})), /No permitido/);
  assert.match(await reasonOf(p.client.writeStorageObjects(p.session, [{ collection: "profile", key: "stats", value: { wins: 999 } }])), /No permitido/);
  assert.match(await reasonOf(p.client.listMatches(p.session)), /No permitido/);
  p.leave();
});

test("sala: entrar, ajustes, chat, invitar y echar", async () => {
  const [ana, leo, eva] = await Promise.all(["ana", "leo", "eva"].map((n) => Player.join(n)));
  const { id, code } = await ana.create({ mode: "teams", score: 9999 });
  const first = await ana.got(OP.STATE);
  assert.strictEqual(first.settings.score, 100);
  assert.strictEqual(first.leader, ana.id);

  await reasonOf(leo.enter(id, "XXXXX"));
  await reasonOf(leo.enter(id, code, "2"));
  assert.match(await reasonOf(leo.rpc("room_find", { code: "ZZZZZ" })), /No hay ninguna sala/);
  await sleep(1200); // Nakama tarda hasta un segundo en poder encontrarla
  const found = await leo.rpc("room_find", { code: code.toLowerCase() });
  assert.strictEqual(found.id, id);
  await leo.enter(id, code);
  await ana.got(OP.STATE, (s) => s.members.length === 2);

  await leo.send(OP.SETTINGS, { mode: "zombies" }); // no la lleva
  await leo.send(OP.TEAM, { team: 2 });
  const state = await ana.got(OP.STATE, (s) => s.members[1].team === 2);
  assert.strictEqual(state.settings.mode, "teams");

  assert.strictEqual((await leo.rpc("room_list", { version: "1" })).rooms.filter((r) => r.code === code).length, 0);
  await ana.send(OP.SETTINGS, { isPublic: true, mode: "inventado", map: "patio" });
  assert.strictEqual((await leo.got(OP.STATE, (s) => s.settings.isPublic)).settings.map, "patio");
  await sleep(1200);
  assert.strictEqual((await eva.rpc("room_list", { version: "1" })).rooms.filter((r) => r.code === code).length, 1);
  assert.strictEqual((await eva.rpc("room_list", { version: "2" })).rooms.filter((r) => r.code === code).length, 0);

  await leo.send(OP.CHAT, { text: " hola\n " });
  assert.deepStrictEqual(await ana.got(OP.CHATTED), { from: leo.name, text: "hola" });

  await ana.send(OP.INVITE, { user: eva.id }); // aún no son amigos
  await sleep(500);
  assert.strictEqual(eva.inbox.length, 0);
  await ana.client.addFriends(ana.session, [], [eva.name]);
  await eva.client.addFriends(eva.session, [ana.id]);
  await ana.send(OP.INVITE, { user: eva.id });
  assert.strictEqual((await eva.got(OP.INVITED)).code, code);

  await ana.send(OP.KICK, { user: leo.id });
  await ana.got(OP.STATE, (s) => s.members.length === 1);
  await leo.got(14);
  await reasonOf(leo.enter(id, code));
  await eva.enter(id, code);
  ana.leave();
  assert.strictEqual((await eva.got(OP.STATE, (s) => s.members.length === 1)).leader, eva.id);
  [leo, eva].forEach((p) => p.leave());
});

test("partida: servidor, pases, resultados y vuelta a la sala", async () => {
  const version = "p-" + run;
  const [ana, leo] = await Promise.all(["pana", "pleo"].map((n) => Player.join(n)));
  const { id, code } = await ana.create({ mode: "deathmatch", map: "patio" }, version);
  await leo.enter(id, code, version);
  await ana.got(OP.STATE, (s) => s.members.length === 2);
  await ana.send(OP.START);
  assert.match((await ana.got(OP.NOTICE)).text, /no hay servidores/);

  const server = { id: "s-" + run, address: "10.0.0.1", port: 7777, version };
  const poll = (fresh = false) => asServer("server_poll", { ...server, fresh });
  assert.strictEqual((await poll(true)).job, null);
  await ana.send(OP.START);
  await ana.got(OP.STATE, (s) => s.phase === "starting");
  const { job } = await poll();
  assert.strictEqual(job.map, "patio");
  assert.deepStrictEqual(job.players.sort(), [ana.id, leo.id].sort());
  assert.ok((await asServer("server_ready", { id: server.id, match: job.match })).ok);

  const go = await leo.got(OP.GO);
  assert.strictEqual(go.address + go.port, "10.0.0.17777");
  const [body, signature] = go.ticket.split(".");
  assert.strictEqual(signature, crypto.createHmac("sha256", TICKET_SECRET).update(body).digest("base64url"));
  const ticket = JSON.parse(Buffer.from(body, "base64url").toString());
  assert.deepStrictEqual([ticket.user, ticket.room, ticket.name], [leo.id, job.match, leo.name]);

  // Entra alguien con la partida empezada: también tiene pase y también cuenta.
  const eva = await Player.join("peva");
  await eva.enter(id, code, version);
  await eva.got(OP.GO);

  const results = [
    { user: leo.id, won: true, kills: 7, deaths: 2, achievements: ["first_blood"] },
    { user: leo.id, won: true, kills: 99, deaths: 0 }, // repetido
    { user: eva.id, won: false, kills: 1, deaths: 3 },
    { user: "00000000-0000-0000-0000-00000000dead", won: true, kills: 50, deaths: 0 },
  ];
  assert.strictEqual((await asServer("server_result", { id: server.id, match: "otra", players: results })).ok, false);
  assert.ok((await asServer("server_result", { id: server.id, match: job.match, players: results })).ok);
  assert.strictEqual((await asServer("server_result", { id: server.id, match: job.match, players: results })).ok, false);
  await ana.got(OP.STATE, (s) => s.phase === "lobby" && s.members.length === 3);

  const read = await ana.client.readStorageObjects(ana.session, { object_ids: [leo, eva].map((p) => ({ collection: "profile", key: "stats", user_id: p.id })) });
  const stats = Object.fromEntries(read.objects.map((o) => [o.user_id, o.value]));
  assert.deepStrictEqual([stats[leo.id].wins, stats[leo.id].kills, stats[leo.id].matches], [1, 7, 1]);
  assert.ok(stats[leo.id].achievements.first_blood > 0);
  assert.strictEqual(stats[eva.id].kills, 1);
  const board = await ana.client.listLeaderboardRecords(ana.session, "wins");
  assert.ok(board.records.some((r) => r.owner_id === leo.id && Number(r.score) === 1));

  // Hasta que el servidor no vuelve a preguntar, no se cuenta con él.
  ana.inbox.length = 0;
  await ana.send(OP.START);
  await ana.got(OP.NOTICE);

  // Otra partida, y el servidor muere: al volver a arrancar se da por perdida.
  await poll();
  await ana.send(OP.START);
  await ana.got(OP.STATE, (s) => s.phase === "starting");
  assert.strictEqual((await poll(true)).job, null);
  assert.match((await ana.got(OP.NOTICE, undefined, 10)).text, /perdido el servidor/);
  await ana.got(OP.STATE, (s) => s.phase === "lobby");
  [ana, leo, eva].forEach((p) => p.leave());
});

test("dos salas no se quedan con el mismo servidor", async () => {
  const version = "d-" + run, server = { id: "d-" + run, address: "10.0.0.2", port: 1, version };
  await asServer("server_poll", { ...server, fresh: true });
  const players = await Promise.all(["uno", "dos", "tres"].map((n) => Player.join(n)));
  await Promise.all(players.map((p) => p.create({ mode: "zombies" }, version)));
  await Promise.all(players.map((p) => p.send(OP.START)));
  await sleep(1500);
  assert.strictEqual(players.filter((p) => p.inbox.some(([o, d]) => o === OP.STATE && d.phase === "starting")).length, 1);
  players.forEach((p) => p.leave());
});
});
