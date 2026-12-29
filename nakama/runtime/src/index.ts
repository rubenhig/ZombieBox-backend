// ZombieBox Nakama Runtime Entry Point

import { rpcGetServerForMatch, rpcGetUserStats } from './rpcs';
import { beforeMatchmakerAdd } from './hooks';

function InitModule(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
) {
  logger.info('===========================================');
  logger.info('Initializing ZombieBox Nakama Runtime...');
  logger.info('===========================================');

  // Register RPCs
  logger.info('Registering RPCs...');
  initializer.registerRpc('getServerForMatch', rpcGetServerForMatch);
  initializer.registerRpc('getUserStats', rpcGetUserStats);
  logger.info('✓ RPCs registered: getServerForMatch, getUserStats');

  // Register Hooks
  logger.info('Registering hooks...');
  initializer.registerBeforeMatchmakerAdd(beforeMatchmakerAdd);
  logger.info('✓ Hooks registered: beforeMatchmakerAdd');

  logger.info('===========================================');
  logger.info('ZombieBox Runtime initialized successfully!');
  logger.info('===========================================');
}

// Required for Nakama to load the module
// @ts-ignore
!InitModule && InitModule.bind(null);
