// Type definitions for Nakama TypeScript runtime

declare namespace nkruntime {
  interface Context {
    env: { [key: string]: string };
    executionMode: string;
    headers: { [key: string]: string[] };
    queryParams: { [key: string]: string[] };
    userId: string;
    username: string;
    vars: { [key: string]: string };
    userSessionExp: number;
    sessionId: string;
    clientIP: string;
    clientPort: string;
  }

  interface Logger {
    debug(message: string, ...args: any[]): void;
    info(message: string, ...args: any[]): void;
    warn(message: string, ...args: any[]): void;
    error(message: string, ...args: any[]): void;
  }

  interface Nakama {
    storageRead(objectIds: StorageReadRequest[]): StorageObject[];
    storageWrite(objects: StorageWriteRequest[]): StorageWriteAck[];
    storageDelete(objectIds: StorageDeleteRequest[]): void;
    leaderboardRecordWrite(
      id: string,
      ownerId: string,
      username: string,
      score: number,
      subscore: number,
      metadata?: { [key: string]: any }
    ): void;
    accountGetId(userId: string): Account;
  }

  interface Initializer {
    registerRpc(id: string, fn: RpcFunction): void;
    registerBeforeAuthenticateCustom(fn: BeforeHookFunction<any>): void;
    registerAfterAuthenticateCustom(fn: AfterHookFunction<any>): void;
    registerBeforeMatchmakerAdd(fn: BeforeHookFunction<MatchmakerAdd>): void;
    registerAfterMatchmakerAdd(fn: AfterHookFunction<any>): void;
  }

  interface StorageReadRequest {
    collection: string;
    key: string;
    userId: string | null;
  }

  interface StorageObject {
    collection: string;
    key: string;
    userId: string;
    value: string;
    version: string;
    permissionRead: number;
    permissionWrite: number;
    createTime: number;
    updateTime: number;
  }

  interface StorageWriteRequest {
    collection: string;
    key: string;
    userId: string | null;
    value: string;
    version?: string;
    permissionRead?: number;
    permissionWrite?: number;
  }

  interface StorageWriteAck {
    collection: string;
    key: string;
    userId: string;
    version: string;
  }

  interface StorageDeleteRequest {
    collection: string;
    key: string;
    userId: string | null;
    version?: string;
  }

  interface MatchmakerAdd {
    query: string;
    minCount: number;
    maxCount: number;
    stringProperties?: { [key: string]: string };
    numericProperties?: { [key: string]: number };
  }

  interface Account {
    user: User;
    wallet: string;
    email: string;
    devices: Device[];
    customId: string;
  }

  interface User {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    langTag: string;
    location: string;
    timezone: string;
    metadata: string;
    createTime: number;
    updateTime: number;
  }

  interface Device {
    id: string;
  }

  interface Request {
    [key: string]: any;
  }

  type RpcFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    payload: string
  ) => string | void;

  type BeforeHookFunction<T> = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    data: T
  ) => T | void;

  type AfterHookFunction<T> = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    data: T,
    request: Request
  ) => void;
}

declare function InitModule(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): void;
