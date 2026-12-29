#!/bin/bash
# Build script for Nakama runtime

set -e

echo "======================================"
echo "Building ZombieBox Nakama Runtime"
echo "======================================"

cd "$(dirname "$0")/../nakama/runtime"

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

# Clean previous build
echo "Cleaning previous build..."
npm run clean

# Build TypeScript
echo "Compiling TypeScript..."
npm run build

# Check if build was successful
if [ -d "build" ] && [ -f "build/index.js" ]; then
  echo "✓ Build successful!"
  echo "✓ Output: nakama/runtime/build/"
  ls -lh build/
else
  echo "✗ Build failed!"
  exit 1
fi

echo "======================================"
echo "Build complete!"
echo "======================================"
