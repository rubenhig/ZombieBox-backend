const InitModule: nkruntime.InitModule = function (_ctx, logger, nk, initializer) {
  initializer.registerMatch(ROOM, {
    matchInit: matchInit, matchJoinAttempt: matchJoinAttempt, matchJoin: matchJoin, matchLeave: matchLeave,
    matchLoop: matchLoop, matchSignal: matchSignal, matchTerminate: matchTerminate,
  });
  initializer.registerRpc("room_create", rpcRoomCreate);
  initializer.registerRpc("room_find", rpcRoomFind);
  initializer.registerRpc("room_list", rpcRoomList);
  initializer.registerRpc("account_name", rpcAccountName);
  initializer.registerRpc("server_poll", rpcServerPoll);
  initializer.registerRpc("server_ready", rpcServerReady);
  initializer.registerRpc("server_result", rpcServerResult);

  initializer.registerBeforeAuthenticateEmail(beforeEmail);
  initializer.registerBeforeAuthenticateDevice(forbid);
  initializer.registerBeforeAuthenticateCustom(forbid);
  initializer.registerBeforeAuthenticateGoogle(beforeGoogle);
  initializer.registerBeforeAuthenticateApple(forbid);
  initializer.registerBeforeAuthenticateFacebook(forbid);
  initializer.registerBeforeAuthenticateFacebookInstantGame(forbid);
  initializer.registerBeforeAuthenticateGameCenter(forbid);
  initializer.registerBeforeAuthenticateSteam(forbid);
  initializer.registerBeforeUpdateAccount(forbid);
  initializer.registerBeforeListMatches(forbid);
  initializer.registerBeforeWriteStorageObjects(forbid);
  initializer.registerBeforeDeleteStorageObjects(forbid);

  nk.leaderboardCreate("wins", true, nkruntime.SortOrder.DESCENDING, nkruntime.Operator.BEST);
  nk.leaderboardCreate("wave", true, nkruntime.SortOrder.DESCENDING, nkruntime.Operator.BEST);
  logger.info("ZombieBox listo");
};

// Nakama busca InitModule por su nombre; así el compilador no se queja de que no se usa.
(function (_keep) { })(InitModule);
