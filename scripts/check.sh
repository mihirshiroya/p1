#!/usr/bin/env bash
# Local fast suite. Live, isolated builds require ./dev and the browser journey.
set -euo pipefail
cd "$(dirname "$0")/.."
export npm_config_cache="${npm_config_cache:-$PWD/frontend/.cache/npm}"
backend/mvnw verify
(
  cd frontend
  npm run contract -- --check
  npm test
  npm run build
)
python3 -m unittest discover -s runner -v
python3 -m unittest discover -s evaluation -v
docker compose --profile infra config --quiet
