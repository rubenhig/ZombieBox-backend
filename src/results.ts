// Estadísticas y logros. Solo los escribe el servidor de partida; cualquiera los puede leer.

const SYSTEM_USER = "00000000-0000-0000-0000-000000000000";
const PROFILE = "profile";

interface PlayerResult {
  user: string;
  won: boolean;
  kills: number;
  deaths: number;
  wave: number;
  achievements: string[];
  /** Nombre de cada compañero al que ha reanimado, y cuántas veces. */
  rescued: { [name: string]: number };
}

interface Profile {
  matches: number;
  wins: number;
  kills: number;
  deaths: number;
  zombies: number;
  wave: number;
  rescues: number;
  /** Logro y cuándo se consiguió. */
  achievements: { [id: string]: number };
}

function emptyProfile(): Profile {
  return { matches: 0, wins: 0, kills: 0, deaths: 0, zombies: 0, wave: 0, rescues: 0, achievements: {} };
}

function readProfiles(nk: nkruntime.Nakama, users: string[]): { [user: string]: Profile } {
  const all: { [user: string]: Profile } = {};
  users.forEach(function (u) { all[u] = emptyProfile(); });
  if (users.length === 0) return all;
  nk.storageRead(users.map(function (u) { return { collection: PROFILE, key: "stats", userId: u }; }))
    .forEach(function (o) { all[o.userId as string] = o.value as Profile; });
  return all;
}

function saveResults(logger: nkruntime.Logger, nk: nkruntime.Nakama, job: Job, results: PlayerResult[]): void {
  // Solo cuentan quienes tenían pase, y una vez cada uno.
  const seen: { [user: string]: boolean } = {};
  const valid = results.filter(function (r) {
    if (seen[r.user] || job.players.indexOf(r.user) < 0) return false;
    return seen[r.user] = true;
  });
  if (valid.length === 0) return;
  const profiles = readProfiles(nk, valid.map(function (r) { return r.user; }));
  const zombies = job.settings.mode === "zombies";
  valid.forEach(function (r) {
    const p = profiles[r.user];
    p.matches++;
    if (r.won) p.wins++;
    if (zombies) p.zombies += r.kills; else p.kills += r.kills;
    p.deaths += r.deaths;
    p.wave = Math.max(p.wave, r.wave || 0);
    for (const name in r.rescued || {}) p.rescues += r.rescued[name];
    (r.achievements || []).forEach(function (id) { if (!p.achievements[id]) p.achievements[id] = now(); });
  });
  nk.storageWrite(valid.map(function (r) {
    return { collection: PROFILE, key: "stats", userId: r.user, value: profiles[r.user], permissionRead: 2, permissionWrite: 0 } as nkruntime.StorageWriteRequest;
  }));
  nk.usersGetId(valid.map(function (r) { return r.user; })).forEach(function (u) {
    const p = profiles[u.userId];
    nk.leaderboardRecordWrite(zombies ? "wave" : "wins", u.userId, u.username, zombies ? p.wave : p.wins, zombies ? p.zombies : p.kills);
  });
  logger.info("Resultados de %s: %s jugadores", job.match, String(valid.length));
}
