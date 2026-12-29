# ZombieBox - Nakama Runtime: Guía de Implementación

> **Versión**: 1.0
> **Fecha**: Febrero 2026
> **Audiencia**: Desarrolladores Backend

---

## Índice

1. [Setup del Entorno](#1-setup-del-entorno)
2. [Estructura del Proyecto](#2-estructura-del-proyecto)
3. [Desarrollo del Runtime](#3-desarrollo-del-runtime)
4. [RPCs Implementados](#4-rpcs-implementados)
5. [Hooks y Validaciones](#5-hooks-y-validaciones)
6. [Orchestrator de Servidores](#6-orchestrator-de-servidores)
7. [Testing](#7-testing)
8. [Deployment](#8-deployment)
9. [Troubleshooting](#9-troubleshooting)

---

## 1. Setup del Entorno

### 1.1 Requisitos

- Docker 24+ y Docker Compose 2+
- Node.js 18+ y npm 9+
- TypeScript 5+
- Git
- (Opcional) VSCode con extensiones: ESLint, Prettier, Docker

### 1.2 Primera Instalación

```bash
# 1. Clonar repositorio
git clone https://github.com/user/ZombieBox-backend.git
cd ZombieBox-backend

# 2. Instalar dependencias del runtime
cd nakama/runtime
npm install

# 3. Instalar dependencias del orchestrator
cd ../../orchestrator
npm install

# 4. Volver a raíz
cd ..

# 5. Configurar variables de entorno
cp .env.example .env
# Editar .env con tus valores

# 6. Iniciar servicios
docker-compose up -d

# 7. Verificar
curl http://localhost:7350/
# Respuesta esperada: {"health":true}
```

### 1.3 Configuración del .env

```bash
# .env
NAKAMA_HOST=0.0.0.0
NAKAMA_PORT=7350
NAKAMA_SERVER_KEY=defaultkey  # ⚠️ Cambiar en producción

# PostgreSQL
POSTGRES_USER=nakama
POSTGRES_PASSWORD=localdev  # ⚠️ Cambiar en producción
POSTGRES_DB=nakama

# Orchestrator
ORCHESTRATOR_HOST=orchestrator
ORCHESTRATOR_PORT=3000
DOCKER_HOST=unix:///var/run/docker.sock

# Google OAuth (obtener en console.cloud.google.com)
GOOGLE_OAUTH_CLIENT_ID=your-client-id
GOOGLE_OAUTH_CLIENT_SECRET=your-client-secret

# Servidor Dedicado
GODOT_SERVER_IMAGE=zombiebox-server:latest
PUBLIC_IP=127.0.0.1  # ⚠️ Cambiar a IP pública en producción
```

### 1.4 Docker Compose

```yaml
# backend/docker-compose.yml
version: '3.9'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER}"]
      interval: 10s
      timeout: 5s
      retries: 5

  nakama:
    image: heroiclabs/nakama:3.20.1
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      - NAKAMA_DSN=postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}?sslmode=disable
    volumes:
      - ../nakama/runtime/build:/nakama/data/modules
      - ../nakama/config:/nakama/data
    ports:
      - "7350:7350"  # HTTP
      - "7351:7351"  # gRPC
    command: >
      /nakama/nakama
      --config /nakama/data/nakama.yml
      --database.address postgres:5432
      --logger.level DEBUG
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:7350/"]
      interval: 10s
      timeout: 5s
      retries: 5

  orchestrator:
    build:
      context: ../orchestrator
      dockerfile: Dockerfile
    depends_on:
      - nakama
    environment:
      - DOCKER_HOST=unix:///var/run/docker.sock
      - NAKAMA_HOST=nakama
      - NAKAMA_PORT=7350
      - PUBLIC_IP=${PUBLIC_IP}
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    ports:
      - "3000:3000"

volumes:
  postgres_data:
```

---

## 2. Estructura del Proyecto

### 2.1 Árbol de Directorios

```
nakama/
├── runtime/
│   ├── src/
│   │   ├── index.ts                    # Entry point
│   │   ├── types/
│   │   │   ├── nakama.d.ts             # Type definitions
│   │   │   └── custom.ts               # Custom types
│   │   ├── rpcs/
│   │   │   ├── getServerForMatch.ts    # RPC: Asignar servidor
│   │   │   ├── reportMatchEnd.ts       # RPC: Reportar stats
│   │   │   ├── getUserStats.ts         # RPC: Stats del jugador
│   │   │   └── index.ts                # Exportar todos los RPCs
│   │   ├── hooks/
│   │   │   ├── beforeMatchmakerAdd.ts  # Hook: Validar matchmaking
│   │   │   ├── afterAuthenticate.ts    # Hook: Post-auth logic
│   │   │   └── index.ts
│   │   ├── services/
│   │   │   ├── orchestrator.ts         # Cliente del orchestrator
│   │   │   ├── storage.ts              # Helpers de storage
│   │   │   └── leaderboard.ts          # Helpers de leaderboard
│   │   └── utils/
│   │       ├── logger.ts               # Logger wrapper
│   │       ├── jwt.ts                  # JWT generation
│   │       └── validation.ts           # Validaciones
│   │
│   ├── build/                          # Compiled JS (gitignored)
│   ├── tests/
│   │   ├── rpcs.test.ts
│   │   └── hooks.test.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── jest.config.js
│
├── config/
│   └── nakama.yml                      # Configuración de Nakama
│
└── data/                               # Runtime data (gitignored)
```

### 2.2 package.json del Runtime

```json
{
  "name": "zombiebox-nakama-runtime",
  "version": "1.0.0",
  "description": "Custom runtime for ZombieBox Nakama backend",
  "main": "build/index.js",
  "scripts": {
    "build": "tsc",
    "watch": "tsc --watch",
    "test": "jest",
    "test:watch": "jest --watch",
    "lint": "eslint src/**/*.ts",
    "format": "prettier --write src/**/*.ts"
  },
  "dependencies": {
    "nakama-runtime": "^1.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@typescript-eslint/eslint-plugin": "^6.0.0",
    "@typescript-eslint/parser": "^6.0.0",
    "eslint": "^8.0.0",
    "jest": "^29.0.0",
    "prettier": "^3.0.0",
    "ts-jest": "^29.0.0",
    "typescript": "^5.0.0"
  }
}
```

### 2.3 tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./build",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "moduleResolution": "node",
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "build", "tests"]
}
```

---

## 3. Desarrollo del Runtime

### 3.1 Entry Point (index.ts)

```typescript
// src/index.ts

// Import RPCs
import { rpcGetServerForMatch } from './rpcs/getServerForMatch';
import { rpcReportMatchEnd } from './rpcs/reportMatchEnd';
import { rpcGetUserStats } from './rpcs/getUserStats';

// Import Hooks
import { beforeMatchmakerAdd } from './hooks/beforeMatchmakerAdd';
import { afterAuthenticate } from './hooks/afterAuthenticate';

// Initialize module
function InitModule(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
) {
  logger.info('Initializing ZombieBox Runtime...');

  // Register RPCs
  initializer.registerRpc('getServerForMatch', rpcGetServerForMatch);
  initializer.registerRpc('reportMatchEnd', rpcReportMatchEnd);
  initializer.registerRpc('getUserStats', rpcGetUserStats);

  // Register Hooks
  initializer.registerBeforeAuthenticateCustom(afterAuthenticate);
  initializer.registerBeforeMatchmakerAdd(beforeMatchmakerAdd);

  logger.info('ZombieBox Runtime initialized successfully');
}

// This is required for Nakama to load the module
!InitModule && InitModule.bind(null);
```

### 3.2 Custom Types

```typescript
// src/types/custom.ts

export interface Server {
  id: string;
  ip: string;
  port: number;
  status: 'starting' | 'idle' | 'active' | 'stopping';
  playerCount: number;
  maxPlayers: number;
  matchId?: string;
  region?: string;
  startedAt: number;
}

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

export interface MatchStats {
  matchId: string;
  duration: number;
  wavesSurvived: number;
  players: PlayerStats[];
  timestamp: number;
}

export interface PlayerStats {
  userId: string;
  kills: number;
  deaths: number;
  damageDealt: number;
  damageTaken: number;
}

export interface UserCareerStats {
  totalKills: number;
  totalDeaths: number;
  matchesPlayed: number;
  bestWaves: number;
  totalDamage: number;
  lastPlayed: number;
}
```

### 3.3 Workflow de Desarrollo

```bash
# Terminal 1: Compilar en modo watch
cd nakama/runtime
npm run watch

# Terminal 2: Logs de Nakama
cd ../../backend
docker-compose logs -f nakama

# Terminal 3: Reiniciar Nakama cuando cambies código
docker-compose restart nakama
```

**Tip**: Crear script `dev.sh`:
```bash
#!/bin/bash
# dev.sh
cd nakama/runtime
npm run build
cd ../../backend
docker-compose restart nakama
docker-compose logs -f nakama
```

---

## 4. RPCs Implementados

### 4.1 RPC: Get Server For Match

```typescript
// src/rpcs/getServerForMatch.ts

import { callOrchestratorAPI } from '../services/orchestrator';
import { generateMatchToken } from '../utils/jwt';
import { validateMatchId } from '../utils/validation';

export function rpcGetServerForMatch(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  // 1. Parse and validate request
  let request: GetServerRequest;
  try {
    request = JSON.parse(payload);
  } catch (error) {
    throw Error('Invalid JSON payload');
  }

  if (!validateMatchId(request.matchId)) {
    throw Error('Invalid matchId');
  }

  logger.info('Getting server for match', {
    matchId: request.matchId,
    playerCount: request.playerCount,
  });

  // 2. Check if match already has assigned server
  const existingServer = getAssignedServer(nk, request.matchId);
  if (existingServer) {
    logger.info('Reusing existing server', { serverId: existingServer.id });
    return JSON.stringify({
      ip: existingServer.ip,
      port: existingServer.port,
      token: generateMatchToken(request.matchId),
      serverId: existingServer.id,
    });
  }

  // 3. Check for idle servers
  const idleServers = getIdleServers(nk, request.region);
  if (idleServers.length > 0) {
    const server = idleServers[0];
    assignServerToMatch(nk, server.id, request.matchId);
    logger.info('Assigned idle server', { serverId: server.id });

    return JSON.stringify({
      ip: server.ip,
      port: server.port,
      token: generateMatchToken(request.matchId),
      serverId: server.id,
    });
  }

  // 4. No idle servers, spawn new one
  logger.info('No idle servers, spawning new one');
  const newServer = spawnNewServer(
    logger,
    nk,
    request.playerCount,
    request.region
  );

  return JSON.stringify({
    ip: newServer.ip,
    port: newServer.port,
    token: generateMatchToken(request.matchId),
    serverId: newServer.id,
  });
}

function getIdleServers(
  nk: nkruntime.Nakama,
  region?: string
): Server[] {
  const objects = nk.storageRead([
    {
      collection: 'servers',
      key: 'pool',
      userId: null,
    },
  ]);

  if (objects.length === 0) return [];

  const pool: Server[] = JSON.parse(objects[0].value);
  return pool.filter(
    (s) => s.status === 'idle' && (!region || s.region === region)
  );
}

function spawnNewServer(
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  playerCount: number,
  region?: string
): Server {
  // Call orchestrator API
  const response = callOrchestratorAPI('/servers/spawn', 'POST', {
    playerCount,
    region: region || 'us-east',
  });

  const server: Server = response.server;

  // Register in Nakama storage
  registerServer(nk, server);

  logger.info('Spawned new server', { serverId: server.id });

  return server;
}

function assignServerToMatch(
  nk: nkruntime.Nakama,
  serverId: string,
  matchId: string
) {
  // Update server status
  const objects = nk.storageRead([
    {
      collection: 'servers',
      key: 'pool',
      userId: null,
    },
  ]);

  const pool: Server[] = JSON.parse(objects[0].value);
  const server = pool.find((s) => s.id === serverId);

  if (server) {
    server.status = 'active';
    server.matchId = matchId;

    nk.storageWrite([
      {
        collection: 'servers',
        key: 'pool',
        userId: null,
        value: JSON.stringify(pool),
      },
    ]);
  }
}

function registerServer(nk: nkruntime.Nakama, server: Server) {
  const objects = nk.storageRead([
    {
      collection: 'servers',
      key: 'pool',
      userId: null,
    },
  ]);

  let pool: Server[] = objects.length > 0 ? JSON.parse(objects[0].value) : [];
  pool.push(server);

  nk.storageWrite([
    {
      collection: 'servers',
      key: 'pool',
      userId: null,
      value: JSON.stringify(pool),
    },
  ]);
}

function getAssignedServer(
  nk: nkruntime.Nakama,
  matchId: string
): Server | null {
  const objects = nk.storageRead([
    {
      collection: 'servers',
      key: 'pool',
      userId: null,
    },
  ]);

  if (objects.length === 0) return null;

  const pool: Server[] = JSON.parse(objects[0].value);
  return pool.find((s) => s.matchId === matchId) || null;
}
```

### 4.2 RPC: Report Match End

```typescript
// src/rpcs/reportMatchEnd.ts

import { updatePlayerStats } from '../services/storage';
import { updateLeaderboards } from '../services/leaderboard';

export function rpcReportMatchEnd(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  // 1. Validate caller is a server (check auth token)
  if (!isServerAuth(ctx)) {
    throw Error('Unauthorized: Only servers can report matches');
  }

  // 2. Parse stats
  let stats: MatchStats;
  try {
    stats = JSON.parse(payload);
  } catch (error) {
    throw Error('Invalid JSON payload');
  }

  logger.info('Received match end report', {
    matchId: stats.matchId,
    players: stats.players.length,
    waves: stats.wavesSurvived,
  });

  // 3. Update player stats
  for (const playerStat of stats.players) {
    try {
      updatePlayerStats(nk, playerStat, stats.wavesSurvived);
    } catch (error) {
      logger.error('Failed to update player stats', {
        userId: playerStat.userId,
        error: error.message,
      });
    }
  }

  // 4. Update leaderboards
  updateLeaderboards(nk, stats);

  // 5. Store match history
  storeMatchHistory(nk, stats);

  // 6. Free server (mark as idle)
  freeServer(nk, stats.matchId);

  logger.info('Match stats processed successfully', {
    matchId: stats.matchId,
  });

  return JSON.stringify({ success: true });
}

function isServerAuth(ctx: nkruntime.Context): boolean {
  // Check if the caller has server privileges
  // TODO: Implement proper server authentication
  const metadata = ctx.env;
  return metadata['server_key'] === process.env.SERVER_SECRET;
}

function storeMatchHistory(nk: nkruntime.Nakama, stats: MatchStats) {
  nk.storageWrite([
    {
      collection: 'match_history',
      key: stats.matchId,
      userId: null,
      value: JSON.stringify(stats),
      permissionRead: 2, // Public read
      permissionWrite: 0, // No write
    },
  ]);
}

function freeServer(nk: nkruntime.Nakama, matchId: string) {
  const objects = nk.storageRead([
    {
      collection: 'servers',
      key: 'pool',
      userId: null,
    },
  ]);

  if (objects.length === 0) return;

  const pool: Server[] = JSON.parse(objects[0].value);
  const server = pool.find((s) => s.matchId === matchId);

  if (server) {
    server.status = 'idle';
    server.matchId = undefined;
    server.playerCount = 0;

    nk.storageWrite([
      {
        collection: 'servers',
        key: 'pool',
        userId: null,
        value: JSON.stringify(pool),
      },
    ]);
  }
}
```

### 4.3 Services: Storage Helpers

```typescript
// src/services/storage.ts

export function updatePlayerStats(
  nk: nkruntime.Nakama,
  playerStat: PlayerStats,
  wavesSurvived: number
) {
  // Read current stats
  const objects = nk.storageRead([
    {
      collection: 'player_stats',
      key: 'career',
      userId: playerStat.userId,
    },
  ]);

  let currentStats: UserCareerStats =
    objects.length > 0
      ? JSON.parse(objects[0].value)
      : {
          totalKills: 0,
          totalDeaths: 0,
          matchesPlayed: 0,
          bestWaves: 0,
          totalDamage: 0,
          lastPlayed: 0,
        };

  // Update
  currentStats.totalKills += playerStat.kills;
  currentStats.totalDeaths += playerStat.deaths;
  currentStats.matchesPlayed += 1;
  currentStats.bestWaves = Math.max(currentStats.bestWaves, wavesSurvived);
  currentStats.totalDamage += playerStat.damageDealt;
  currentStats.lastPlayed = Date.now();

  // Write back
  nk.storageWrite([
    {
      collection: 'player_stats',
      key: 'career',
      userId: playerStat.userId,
      value: JSON.stringify(currentStats),
      permissionRead: 2, // Public read
      permissionWrite: 1, // Owner write
    },
  ]);
}
```

### 4.4 Services: Leaderboard Helpers

```typescript
// src/services/leaderboard.ts

export function updateLeaderboards(
  nk: nkruntime.Nakama,
  stats: MatchStats
) {
  // Update "Waves Survived" leaderboard
  for (const player of stats.players) {
    nk.leaderboardRecordWrite(
      'waves_survived', // leaderboard ID
      player.userId,
      player.userId,
      stats.wavesSurvived,
      0 // subscore
    );
  }

  // Update "Total Kills" leaderboard
  for (const player of stats.players) {
    // Read current total
    const objects = nk.storageRead([
      {
        collection: 'player_stats',
        key: 'career',
        userId: player.userId,
      },
    ]);

    if (objects.length > 0) {
      const careerStats: UserCareerStats = JSON.parse(objects[0].value);

      nk.leaderboardRecordWrite(
        'total_kills',
        player.userId,
        player.userId,
        careerStats.totalKills,
        0
      );
    }
  }
}
```

---

## 5. Hooks y Validaciones

### 5.1 Hook: Before Matchmaker Add

```typescript
// src/hooks/beforeMatchmakerAdd.ts

export function beforeMatchmakerAdd(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  data: nkruntime.MatchmakerAdd
): nkruntime.MatchmakerAdd {
  const userId = ctx.userId;

  logger.info('Player attempting to join matchmaker', { userId });

  // 1. Check if user is banned
  const banCheck = nk.storageRead([
    {
      collection: 'user_moderation',
      key: 'ban_status',
      userId: userId,
    },
  ]);

  if (banCheck.length > 0) {
    const banData = JSON.parse(banCheck[0].value);
    if (banData.banned && banData.banExpiry > Date.now()) {
      throw Error(`User is banned until ${new Date(banData.banExpiry)}`);
    }
  }

  // 2. Enrich matchmaker properties with skill tier
  const userProfile = nk.storageRead([
    {
      collection: 'player_stats',
      key: 'career',
      userId: userId,
    },
  ]);

  if (userProfile.length > 0) {
    const stats: UserCareerStats = JSON.parse(userProfile[0].value);
    const skillTier = calculateSkillTier(stats);

    data.stringProperties = {
      ...data.stringProperties,
      skill_tier: skillTier,
    };

    logger.info('Enriched matchmaker data', {
      userId,
      skillTier,
    });
  }

  return data;
}

function calculateSkillTier(stats: UserCareerStats): string {
  const kd = stats.totalKills / Math.max(stats.totalDeaths, 1);

  if (kd > 2.0) return 'high';
  if (kd > 1.0) return 'medium';
  return 'low';
}
```

### 5.2 Hook: After Authenticate

```typescript
// src/hooks/afterAuthenticate.ts

export function afterAuthenticate(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  data: nkruntime.AuthenticateCustomRequest,
  request: nkruntime.Request
): void {
  logger.info('User authenticated', {
    userId: ctx.userId,
    username: ctx.username,
  });

  // Initialize player stats if new user
  const existingStats = nk.storageRead([
    {
      collection: 'player_stats',
      key: 'career',
      userId: ctx.userId,
    },
  ]);

  if (existingStats.length === 0) {
    logger.info('New user detected, initializing stats', {
      userId: ctx.userId,
    });

    const initialStats: UserCareerStats = {
      totalKills: 0,
      totalDeaths: 0,
      matchesPlayed: 0,
      bestWaves: 0,
      totalDamage: 0,
      lastPlayed: Date.now(),
    };

    nk.storageWrite([
      {
        collection: 'player_stats',
        key: 'career',
        userId: ctx.userId,
        value: JSON.stringify(initialStats),
        permissionRead: 2,
        permissionWrite: 1,
      },
    ]);
  }
}
```

---

## 6. Orchestrator de Servidores

### 6.1 Estructura

```
orchestrator/
├── src/
│   ├── server.js              # Express server
│   ├── docker-client.js       # Docker API wrapper
│   ├── pool-manager.js        # Server pool management
│   └── health-checker.js      # Health check service
├── Dockerfile
├── package.json
└── .env.example
```

### 6.2 Implementación Completa

Ver ejemplo en [nakama-integration.md Sección 7.4](../../ZombieBox/docs/nakama-integration.md#74-orquestador-de-contenedores-ejemplo-simplificado)

---

## 7. Testing

### 7.1 Unit Tests

```typescript
// tests/rpcs.test.ts

import { rpcGetServerForMatch } from '../src/rpcs/getServerForMatch';

describe('getServerForMatch RPC', () => {
  let mockCtx: any;
  let mockLogger: any;
  let mockNk: any;

  beforeEach(() => {
    mockCtx = { userId: 'test-user' };
    mockLogger = {
      info: jest.fn(),
      error: jest.fn(),
    };
    mockNk = {
      storageRead: jest.fn(),
      storageWrite: jest.fn(),
    };
  });

  it('should return existing server if match already assigned', () => {
    mockNk.storageRead.mockReturnValue([
      {
        value: JSON.stringify([
          {
            id: 'server-1',
            ip: '1.2.3.4',
            port: 7777,
            status: 'active',
            matchId: 'match-123',
          },
        ]),
      },
    ]);

    const payload = JSON.stringify({
      matchId: 'match-123',
      playerCount: 2,
    });

    const result = rpcGetServerForMatch(mockCtx, mockLogger, mockNk, payload);
    const response = JSON.parse(result);

    expect(response.serverId).toBe('server-1');
    expect(response.ip).toBe('1.2.3.4');
    expect(response.port).toBe(7777);
  });
});
```

### 7.2 Integration Tests

```bash
# Requiere Nakama corriendo
npm run test:integration
```

### 7.3 E2E Tests

```bash
# Requiere todo el stack + cliente Godot
./scripts/test-local.sh
```

---

## 8. Deployment

### 8.1 Build para Producción

```bash
# 1. Build runtime
cd nakama/runtime
npm run build

# 2. Build orchestrator
cd ../../orchestrator
docker build -t zombiebox-orchestrator:latest .

# 3. Build Nakama (si custom image)
cd ../backend
docker-compose build
```

### 8.2 Deploy a Producción

```bash
./scripts/deploy.sh production
```

### 8.3 Variables de Entorno (Producción)

```bash
# .env.production
NAKAMA_SERVER_KEY=<strong-random-key>
POSTGRES_PASSWORD=<strong-password>
GOOGLE_OAUTH_CLIENT_ID=<production-client-id>
GOOGLE_OAUTH_CLIENT_SECRET=<production-secret>
PUBLIC_IP=<server-public-ip>
SERVER_SECRET=<server-auth-secret>
```

---

## 9. Troubleshooting

### 9.1 Nakama no inicia

```bash
# Verificar logs
docker-compose logs nakama

# Verificar PostgreSQL
docker-compose logs postgres

# Reiniciar servicios
docker-compose down
docker-compose up -d
```

### 9.2 Runtime no se carga

```bash
# Verificar que build/ existe
ls -la nakama/runtime/build/

# Recompilar
cd nakama/runtime
npm run build

# Verificar permisos
chmod -R 755 build/

# Reiniciar Nakama
docker-compose restart nakama
```

### 9.3 RPCs no responden

```bash
# Ver logs en tiempo real
docker-compose logs -f nakama

# Verificar que RPC está registrado
curl -X POST http://localhost:7350/v2/rpc/getServerForMatch \
  -H "Authorization: Bearer <jwt-token>" \
  -d '{"matchId":"test","playerCount":2}'
```

---

## Recursos

- [Nakama TypeScript Runtime Docs](https://heroiclabs.com/docs/nakama/server-framework/typescript-setup/)
- [Nakama Runtime API Reference](https://heroiclabs.com/docs/nakama/server-framework/typescript-runtime/)
- [Docker Documentation](https://docs.docker.com/)
- [Documento Maestro: nakama-integration.md](../../ZombieBox/docs/nakama-integration.md)
