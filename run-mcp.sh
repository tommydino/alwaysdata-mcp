#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ENV_FILE="$ROOT/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE. Copy .env.local.example to .env and fill in your Alwaysdata values." >&2
  exit 1
fi

set -a
. "$ENV_FILE"
set +a

if [ ! -f "$ROOT/dist/index.js" ]; then
  echo "Missing dist/index.js. Run npm install && npm run build in $ROOT." >&2
  exit 1
fi

exec node "$ROOT/dist/index.js"
