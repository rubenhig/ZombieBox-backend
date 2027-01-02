// Lo que el juego y las salas tienen que entender igual. Los mapas y modos, en scripts/Modes del juego.

const MAX_PLAYERS = 8;

interface ModeRules {
  /** Equipos: se puede elegir bando. */
  teams: boolean;
  maxPlayers: number;
  maps: string[];
  /** Mínimo, máximo y valor normal de lo que hay que alcanzar para ganar. */
  score: number[];
}

const VERSUS_MAPS = ["warehouse", "market", "offices", "street", "station", "patio", "corridors", "crossing"];

const MODES: { [id: string]: ModeRules } = {
  "deathmatch": { teams: false, maxPlayers: 8, maps: VERSUS_MAPS, score: [5, 50, 15] },
  "teams": { teams: true, maxPlayers: 8, maps: VERSUS_MAPS, score: [5, 100, 25] },
  "capture-flag": { teams: true, maxPlayers: 8, maps: VERSUS_MAPS, score: [1, 10, 3] },
  "domination": { teams: true, maxPlayers: 8, maps: VERSUS_MAPS, score: [50, 300, 200] },
  "kill-confirmed": { teams: true, maxPlayers: 8, maps: VERSUS_MAPS, score: [5, 100, 20] },
  "last-standing": { teams: false, maxPlayers: 8, maps: VERSUS_MAPS, score: [1, 10, 3] },
  "zombies": { teams: false, maxPlayers: 4, maps: ["laboratory"], score: [0, 0, 0] },
};

/** Lo que elige quien lleva la sala. */
interface Settings {
  mode: string;
  /** Vacío: al azar. */
  map: string;
  score: number;
  minutes: number;
  /** Se rellena con bots hasta este número. */
  bots: number;
  isPublic: boolean;
}

function defaultSettings(): Settings {
  return { mode: "deathmatch", map: "", score: 15, minutes: 5, bots: 0, isPublic: false };
}

function clampInt(value: any, min: number, max: number, fallback: number): number {
  return typeof value === "number" && isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback;
}

/** Aplica a los ajustes lo que llegue de un cliente, y descarta lo que no valga. */
function changeSettings(old: Settings, wanted: any): Settings {
  const mode = typeof wanted.mode === "string" && MODES.hasOwnProperty(wanted.mode) ? wanted.mode : old.mode;
  const rules = MODES[mode];
  const map = typeof wanted.map === "string" ? wanted.map : old.map;
  const score = mode !== old.mode ? rules.score[2] : old.score;
  return {
    mode: mode,
    map: rules.maps.indexOf(map) >= 0 ? map : "",
    score: clampInt(wanted.score, rules.score[0], rules.score[1], score),
    minutes: clampInt(wanted.minutes, 2, 20, old.minutes),
    bots: Math.min(clampInt(wanted.bots, 0, MAX_PLAYERS, old.bots), rules.maxPlayers),
    isPublic: typeof wanted.isPublic === "boolean" ? wanted.isPublic : old.isPublic,
  };
}
