# ZombieBox Backend

> **Repositorio**: Backend de ZombieBox (Nakama + Orquestación de Servidores)
> **Actualizado**: Febrero 2026

---

## Descripción

Este repositorio contiene la infraestructura de backend para ZombieBox, incluyendo:

- **Nakama Server**: Autenticación, matchmaking, persistencia, social features
- **Runtime Custom**: Lógica server-side en TypeScript para orquestación y validaciones
- **Orchestrator**: Sistema de gestión de servidores dedicados (Docker/Kubernetes)
- **Configuración**: Docker Compose, scripts de deployment, monitoreo

---

## Arquitectura General

```
┌────────────────────────────────────────────────────────┐
│              ESTE REPOSITORIO                          │
├────────────────────────────────────────────────────────┤
│                                                        │
│  ┌──────────────────────────────────────────┐         │
│  │         NAKAMA SERVER                    │         │
│  │  • Auth (Google OAuth)                   │         │
│  │  • Matchmaker                            │         │
│  │  • Storage/Leaderboards                  │         │
│  │  • Social (Chat/Friends)                 │         │
│  │                                          │         │
│  │  Runtime Custom (TypeScript):            │         │
│  │  • RPC: getServerForMatch()              │         │
│  │  • RPC: reportMatchEnd()                 │         │
│  │  • Hooks: Validaciones                   │         │
│  └──────────────────────────────────────────┘         │
│                      │                                 │
│                      ▼                                 │
│  ┌──────────────────────────────────────────┐         │
│  │      CONTAINER ORCHESTRATOR              │         │
│  │  • Pool de servidores Godot              │         │
│  │  • Auto-scaling                          │         │
│  │  • Health checks                         │         │
│  └──────────────────────────────────────────┘         │
│                                                        │
└────────────────────────────────────────────────────────┘
```

---

## Documentación Completa

### 📖 Documento Maestro: Análisis y Diseño

Para entender la **arquitectura completa** de integración entre Cliente, Backend y Servidores Dedicados, consulta:

**[nakama-integration.md](../../ZombieBox/docs/nakama-integration.md)**

Este documento (ubicado en el repositorio principal de ZombieBox) contiene:
- Análisis de necesidades del proyecto
- Capacidades de Nakama
- Matriz de cobertura (qué cubre Nakama vs custom)
- Arquitectura end-to-end
- Flujos completos (login, matchmaking, gameplay)
- Roadmap de implementación
- Decisiones técnicas justificadas

### 🛠️ Implementación Técnica

Para detalles específicos de **cómo implementar** el backend, consulta:

**[NAKAMA_RUNTIME.md](./NAKAMA_RUNTIME.md)** (este repositorio)

Incluye:
- Setup de entorno de desarrollo
- Estructura de carpetas del runtime
- Implementación de RPCs y hooks
- Configuración de Docker/Kubernetes
- Testing y debugging
- Deployment a producción

---

## Quick Start

### Requisitos Previos

- Docker y Docker Compose
- Node.js 18+ (para desarrollo del runtime)
- TypeScript 5+
- Acceso al repositorio de ZombieBox (para testing E2E)

### Desarrollo Local

```bash
# 1. Clonar el repositorio
git clone https://github.com/user/ZombieBox-backend.git
cd ZombieBox-backend

# 2. Copiar variables de entorno
cp .env.example .env

# 3. Iniciar Nakama + PostgreSQL
docker-compose up -d

# 4. Verificar que Nakama está corriendo
curl http://localhost:7350/
# Debe retornar: {"health":true}

# 5. Ver logs
docker-compose logs -f nakama
```

### Estructura del Repositorio

```
ZombieBox-backend/
├── backend/
│   ├── docker-compose.yml      # Nakama + PostgreSQL
│   └── data/                   # Datos persistentes (gitignored)
│
├── nakama/
│   ├── runtime/                # Custom runtime (TypeScript)
│   │   ├── src/
│   │   │   ├── server_orchestration.ts
│   │   │   ├── match_reporting.ts
│   │   │   ├── matchmaker_hooks.ts
│   │   │   └── index.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── build/              # Compiled JS (gitignored)
│   │
│   └── config/
│       └── nakama.yml          # Configuración de Nakama
│
├── orchestrator/
│   ├── src/
│   │   ├── server.js           # API REST para gestión de servers
│   │   ├── docker-client.js
│   │   └── pool-manager.js
│   ├── package.json
│   └── Dockerfile
│
├── scripts/
│   ├── deploy.sh               # Script de deployment
│   ├── test-local.sh           # Testing local
│   └── migrate.sh              # Migraciones de DB
│
├── docs/
│   ├── README.md               # Este archivo
│   ├── NAKAMA_RUNTIME.md       # Guía técnica de implementación
│   └── API.md                  # Documentación de RPCs
│
├── .env.example
├── .gitignore
└── README.md                   # Overview del proyecto
```

---

## Endpoints y RPCs

### RPCs de Nakama (Cliente → Backend)

| RPC | Descripción | Payload |
|-----|-------------|---------|
| `getServerForMatch` | Obtiene IP:Port del servidor asignado | `{matchId, playerCount}` |
| `reportMatchEnd` | Reporta stats al finalizar partida | `{matchId, stats}` |
| `getUserStats` | Obtiene estadísticas del jugador | `{userId}` |
| `getLeaderboard` | Obtiene ranking global | `{type, limit}` |

Ver [API.md](./API.md) para detalles completos.

### API del Orchestrator (Nakama → Orchestrator)

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/servers/available` | GET | Lista servidores idle |
| `/servers/spawn` | POST | Crea nuevo servidor |
| `/servers/:id/health` | GET | Health check |
| `/servers/:id` | DELETE | Detiene servidor |

---

## Relación con Otros Repositorios

| Repositorio | Responsabilidad | Interacción con Backend |
|-------------|-----------------|-------------------------|
| **ZombieBox** (Cliente + Servidor Dedicado) | Runtime del juego | Cliente → Nakama (auth, matchmaking)<br>Servidor → Nakama (report stats) |
| **ZombieBox-backend** (Este repo) | Backend e infraestructura | Provee servicios a clientes<br>Orquesta servidores dedicados |

---

## Desarrollo

### Flujo de Trabajo

1. **Modificar runtime**: Editar TypeScript en `nakama/runtime/src/`
2. **Compilar**: `cd nakama/runtime && npm run build`
3. **Reiniciar Nakama**: `docker-compose restart nakama`
4. **Probar**: Usar cliente de testing o Postman

### Testing

```bash
# Unit tests del runtime
cd nakama/runtime
npm test

# Integration tests (requiere Nakama corriendo)
npm run test:integration

# E2E tests (requiere cliente Godot)
cd ../..
./scripts/test-local.sh
```

### Debugging

```bash
# Ver logs en tiempo real
docker-compose logs -f nakama

# Conectar al contenedor
docker-compose exec nakama sh

# Inspeccionar base de datos
docker-compose exec postgres psql -U nakama
```

---

## Deployment

Ver [NAKAMA_RUNTIME.md](./NAKAMA_RUNTIME.md) sección "Deployment" para instrucciones completas.

**Quick deploy:**
```bash
./scripts/deploy.sh production
```

---

## Contribuir

1. Lee la documentación completa: [nakama-integration.md](../../ZombieBox/docs/nakama-integration.md)
2. Lee la guía técnica: [NAKAMA_RUNTIME.md](./NAKAMA_RUNTIME.md)
3. Crea una branch: `git checkout -b feature/nueva-funcionalidad`
4. Desarrolla y testea localmente
5. Abre un Pull Request

---

## Recursos

- [Nakama Documentation](https://heroiclabs.com/docs/)
- [Nakama TypeScript Runtime](https://heroiclabs.com/docs/nakama/server-framework/typescript-setup/)
- [Docker Documentation](https://docs.docker.com/)
- [Repositorio Principal: ZombieBox](https://github.com/user/ZombieBox)

---

## Soporte

Para preguntas sobre:
- **Arquitectura general**: Ver [nakama-integration.md](../../ZombieBox/docs/nakama-integration.md)
- **Implementación técnica**: Ver [NAKAMA_RUNTIME.md](./NAKAMA_RUNTIME.md)
- **Bugs o features**: Abrir issue en este repositorio
