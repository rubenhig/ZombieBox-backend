# ZombieBox Backend

Backend infrastructure for ZombieBox using Nakama + PostgreSQL.

## Quick Start

### 1. Setup

```bash
# Clone and enter directory
cd ZombieBox-backend

# Copy environment variables
cp .env.example .env
# Edit .env with your values (for now, defaults are fine)

# Install runtime dependencies
cd nakama/runtime
npm install
cd ../..
```

### 2. Build Runtime

```bash
./scripts/build.sh
```

### 3. Start Services

```bash
docker-compose up -d
```

### 4. Verify

```bash
# Check Nakama health
curl http://localhost:7350/
# Should return: {"health":true}

# View logs
docker-compose logs -f nakama
```

### 5. Test RPCs

```bash
./scripts/test-rpcs.sh
```

Expected output:
```json
{
  "payload": "{\"ip\":\"127.0.0.1\",\"port\":7777,\"token\":\"...\",\"serverId\":\"stub-server-1\"}"
}
```

## Development Workflow

```bash
# Make changes to TypeScript files in nakama/runtime/src/

# Build + restart Nakama + view logs
./scripts/dev.sh
```

## Services

| Service | Port | Description |
|---------|------|-------------|
| Nakama HTTP | 7350 | HTTP API |
| Nakama gRPC | 7351 | gRPC API |
| PostgreSQL | 5432 | Database |

## RPCs Implemented (Phase 1+2)

| RPC | Description | Status |
|-----|-------------|--------|
| `getServerForMatch` | Returns server IP:Port for match | ✅ STUB (hardcoded) |
| `getUserStats` | Returns player career stats | ✅ Working |

## What's Next?

This is **Phase 1+2**: Nakama running with stub RPCs.

**Next steps**:
1. Integrate Nakama SDK in Godot client
2. Implement authentication + matchmaking in client
3. Test E2E flow
4. Implement orchestrator (Phase 3)

See [docs/nakama-integration.md](../ZombieBox/docs/nakama-integration.md) for full architecture.

## Troubleshooting

### Nakama won't start

```bash
docker-compose down
docker-compose up -d
docker-compose logs nakama
```

### Runtime not loading

```bash
# Check if build/ exists
ls nakama/runtime/build/

# Rebuild
./scripts/build.sh

# Restart
docker-compose restart nakama
```

### Permission denied on scripts

```bash
chmod +x scripts/*.sh
```

## Documentation

- [Backend README](./docs/README.md) - Overview and quick start
- [Nakama Runtime Guide](./docs/NAKAMA_RUNTIME.md) - Detailed implementation guide
- [Architecture](../ZombieBox/docs/nakama-integration.md) - Full integration architecture
