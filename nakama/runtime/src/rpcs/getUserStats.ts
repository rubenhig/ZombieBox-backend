// RPC: Get User Stats (STUB implementation)

import { UserStatsRequest, UserCareerStats } from '../types/custom';
import { logRpcCall, logRpcSuccess, logRpcError } from '../utils/logger';

export function rpcGetUserStats(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  logRpcCall(logger, 'getUserStats', ctx.userId, payload);

  try {
    // Parse request
    let request: UserStatsRequest = {};
    if (payload && payload.trim() !== '') {
      try {
        request = JSON.parse(payload);
      } catch (error) {
        throw new Error('Invalid JSON payload');
      }
    }

    // Use provided userId or default to caller's userId
    const targetUserId = request.userId || ctx.userId;

    logger.info('Fetching stats for user', { userId: targetUserId });

    // Try to read from storage
    const objects = nk.storageRead([
      {
        collection: 'player_stats',
        key: 'career',
        userId: targetUserId,
      },
    ]);

    let stats: UserCareerStats;

    if (objects.length > 0) {
      // User has stats, return them
      stats = JSON.parse(objects[0].value);
      logger.info('Found existing stats', { userId: targetUserId });
    } else {
      // New user, return initial stats
      logger.info('No stats found, returning initial stats', {
        userId: targetUserId,
      });

      stats = {
        totalKills: 0,
        totalDeaths: 0,
        matchesPlayed: 0,
        bestWaves: 0,
        totalDamage: 0,
        lastPlayed: Date.now(),
      };

      // Initialize stats in storage
      nk.storageWrite([
        {
          collection: 'player_stats',
          key: 'career',
          userId: targetUserId,
          value: JSON.stringify(stats),
          permissionRead: 2, // Public read
          permissionWrite: 1, // Owner write
        },
      ]);
    }

    logRpcSuccess(logger, 'getUserStats', stats);

    return JSON.stringify(stats);
  } catch (error: any) {
    logRpcError(logger, 'getUserStats', error);
    throw error;
  }
}
