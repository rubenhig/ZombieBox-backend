// Custom types for ZombieBox

export interface GetServerRequest {
  matchId: string;
  playerCount: number;
  region?: string;
}

export interface GetServerResponse {
  ip: string;
  port: number;
  token: string;
  serverId: string;
}

export interface UserStatsRequest {
  userId?: string; // If not provided, uses ctx.userId
}

export interface UserCareerStats {
  totalKills: number;
  totalDeaths: number;
  matchesPlayed: number;
  bestWaves: number;
  totalDamage: number;
  lastPlayed: number;
}
