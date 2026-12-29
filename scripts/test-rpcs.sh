#!/bin/bash
# Test RPCs manually

set -e

NAKAMA_HOST="http://localhost:7350"
SERVER_KEY="defaultkey"

echo "======================================"
echo "Testing ZombieBox Nakama RPCs"
echo "======================================"

# First, authenticate to get a session token
echo ""
echo "1. Authenticating as test user..."
AUTH_RESPONSE=$(curl -s -X POST "$NAKAMA_HOST/v2/account/authenticate/device?create=true&username=testuser" \
  -H "Authorization: Basic $(echo -n "$SERVER_KEY:" | base64)" \
  -H "Content-Type: application/json" \
  -d '{"id":"test-device-id"}')

TOKEN=$(echo $AUTH_RESPONSE | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  echo "✗ Authentication failed!"
  echo "Response: $AUTH_RESPONSE"
  exit 1
fi

echo "✓ Authenticated! Token: ${TOKEN:0:20}..."

# Test RPC: getUserStats
echo ""
echo "2. Testing RPC: getUserStats"
STATS_RESPONSE=$(curl -s -X POST "$NAKAMA_HOST/v2/rpc/getUserStats" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}')

echo "Response:"
echo $STATS_RESPONSE | jq '.' || echo $STATS_RESPONSE

# Test RPC: getServerForMatch
echo ""
echo "3. Testing RPC: getServerForMatch"
SERVER_RESPONSE=$(curl -s -X POST "$NAKAMA_HOST/v2/rpc/getServerForMatch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"matchId":"test-match-123","playerCount":2}')

echo "Response:"
echo $SERVER_RESPONSE | jq '.' || echo $SERVER_RESPONSE

echo ""
echo "======================================"
echo "Tests complete!"
echo "======================================"
