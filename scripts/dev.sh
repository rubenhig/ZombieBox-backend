#!/bin/bash
# Development script: build + restart Nakama

set -e

echo "======================================"
echo "ZombieBox Backend - Dev Mode"
echo "======================================"

# Build runtime
./scripts/build.sh

# Restart Nakama
echo ""
echo "Restarting Nakama..."
docker-compose restart nakama

# Wait for Nakama to be ready
echo "Waiting for Nakama to be ready..."
sleep 3

# Check health
echo ""
echo "Checking Nakama health..."
curl -f http://localhost:7350/ && echo "✓ Nakama is healthy!" || echo "✗ Nakama is not responding"

# Show logs
echo ""
echo "======================================"
echo "Showing Nakama logs (Ctrl+C to exit)"
echo "======================================"
docker-compose logs -f nakama
