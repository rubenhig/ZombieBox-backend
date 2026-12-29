// RPC: Get Server For Match (STUB implementation)

import { GetServerRequest, GetServerResponse } from '../types/custom';
import { generateMatchToken } from '../utils/jwt';
import { logRpcCall, logRpcSuccess, logRpcError } from '../utils/logger';

export function rpcGetServerForMatch(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  logRpcCall(logger, 'getServerForMatch', ctx.userId, payload);

  try {
    // Parse request
    let request: GetServerRequest;
    try {
      request = JSON.parse(payload);
    } catch (error) {
      throw new Error('Invalid JSON payload');
    }

    // Validate
    if (!request.matchId) {
      throw new Error('matchId is required');
    }

    if (!request.playerCount || request.playerCount < 2 || request.playerCount > 4) {
      throw new Error('playerCount must be between 2 and 4');
    }

    // STUB: Return hardcoded server info
    // In Phase 3, this will call the orchestrator
    logger.info('STUB: Returning hardcoded server endpoint', {
      matchId: request.matchId,
    });

    const response: GetServerResponse = {
      ip: '127.0.0.1',
      port: 7777,
      token: generateMatchToken(request.matchId),
      serverId: 'stub-server-1',
    };

    logRpcSuccess(logger, 'getServerForMatch', response);

    return JSON.stringify(response);
  } catch (error: any) {
    logRpcError(logger, 'getServerForMatch', error);
    throw error;
  }
}
