#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
export PATH="${HOME}/.blood/bin:${PATH}"
mkdir -p dist
blood test
blood check
blood build bodyrun --emit cdylib --target wasm32-unknown-unknown -o dist/game.wasm
cp web/index.html web/style.css web/game.js web/render.js web/audio.js dist/
echo "built dist/"
