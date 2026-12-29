// Logger utilities

export function logRpcCall(
  logger: nkruntime.Logger,
  rpcName: string,
  userId: string,
  payload?: any
) {
  logger.info(`[RPC:${rpcName}] Called by user ${userId}`, payload || {});
}

export function logRpcSuccess(
  logger: nkruntime.Logger,
  rpcName: string,
  result: any
) {
  logger.info(`[RPC:${rpcName}] Success`, result);
}

export function logRpcError(
  logger: nkruntime.Logger,
  rpcName: string,
  error: any
) {
  logger.error(`[RPC:${rpcName}] Error`, { error: error.message || error });
}
